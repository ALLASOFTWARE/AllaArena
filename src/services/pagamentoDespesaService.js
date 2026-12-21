import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';

import {
  parseExpensePaymentCreate,
  parseExpensePaymentQuery,
} from '../validators/pagamentoDespesaValidator.js';

import {
  paginationOptions,
  paginatedResult,
} from '../utils/pagination.js';

import { parseChargeId } from '../validators/cobrancaValidator.js';
import { moneyToCents } from '../validators/caixaValidator.js';

import {
  withFinancialTransaction,
  loadFinancialActor,
  auditFinancialOperation,
} from './financeiroAccessService.js';

import {
  requireOperationalSubscription,
} from './assinaturaService.js';

import {
  serializeAllocationBalance,
  paymentBalanceFields,
} from './paymentBalanceService.js';

// Dados compartilhados entre pagamentos e estornos.

export const expensePaymentInclude = {
  actor: {
    select: { id: true, name: true },
  },

  allocations: {
    orderBy: { payableId: 'asc' },

    include: {
      reversals: {
        select: { amount: true },
      },

      payable: {
        select: {
          id: true,
          description: true,
          beneficiary: true,
          category: {
            select: { id: true, name: true },
          },
        },
      },
    },
  },

  reversals: {
    orderBy: [
      { createdAt: 'desc' },
      { id: 'desc' },
    ],

    include: {
      actor: {
        select: { id: true, name: true },
      },

      allocations: {
        orderBy: { payableId: 'asc' },
      },
    },
  },
};

export function serializeExpenseReversal(reversal) {
  return {
    ...reversal,
    amount: reversal.amount.toFixed(2),

    allocations: reversal.allocations.map(item => ({
      ...item,
      amount: item.amount.toFixed(2),
    })),
  };
}

export function serializeExpensePayment(payment) {
  return {
    ...payment,
    amount: payment.amount.toFixed(2),

    ...paymentBalanceFields(payment.allocations),

    allocations: payment.allocations.map(
      serializeAllocationBalance
    ),

    reversals: payment.reversals.map(
      serializeExpenseReversal
    ),
  };
}

// Verifica a identidade das alocações.

export function sameExpenseAllocations(previous, current) {
  if (previous.length !== current.length) {
    return false;
  }

  const amounts = new Map(
    previous.map(item => [
      item.payableId,
      moneyToCents(item.amount.toString()),
    ])
  );

  return current.every(item =>
    amounts.get(item.payableId) === moneyToCents(item.amount)
  );
}

// Proteção contra operações duplicadas.

function samePayment(previous, data, actor, paidAt) {
  return (
    previous.actorId === actor.userId &&
    previous.source === data.source &&
    previous.sessionId === data.sessionId &&
    previous.method === data.method &&
    previous.note === data.note &&

    moneyToCents(previous.amount.toString()) ===
      moneyToCents(data.amount) &&

    (
      data.source !== 'EXTERNAL' ||
      previous.paidAt.getTime() === paidAt.getTime()
    ) &&

    sameExpenseAllocations(
      previous.allocations,
      data.allocations
    )
  );
}

// Localiza o caixa aberto do operador.

export async function requireExpenseCashSession(
  tx,
  actor,
  sessionId
) {
  const session = await tx.cashSession.findUnique({
    where: {
      arenaId_id: {
        arenaId: actor.arenaId,
        id: sessionId,
      },
    },
  });

  if (!session || session.closedAt) {
    throw new Error('Caixa aberto não encontrado');
  }

  if (session.operatorId !== actor.userId) {
    throw new Error('Caixa pertence a outro operador');
  }

  return session;
}

// Verifica saldo físico antes da saída em dinheiro.

async function ensureCashBalance(
  tx,
  actor,
  session,
  amount
) {
  const [balance] = await tx.$queryRaw`
    SELECT (
      s."openingAmount" +
      COALESCE((
        SELECT SUM(
          CASE
            WHEN m."type" IN (
              'RECEIPT',
              'SUPPLY',
              'REVERSAL_IN'
            )
            THEN m."amount"
            ELSE -m."amount"
          END
        )
        FROM "CashMovement" m
        WHERE m."arenaId" = s."arenaId"
          AND m."sessionId" = s."id"
          AND m."method" = 'CASH'
      ), 0)
    ) >= ${amount}::numeric AS sufficient

    FROM "CashSession" s
    WHERE s."arenaId" = ${actor.arenaId}::uuid
      AND s."id" = ${session.id}::uuid
  `;

  if (balance?.sufficient !== true) {
    throw new Error(
      'Saldo em dinheiro insuficiente para pagar despesa'
    );
  }
}

// Consulta os saldos líquidos das contas selecionadas.

async function validatePayableBalances(tx, actor, allocations) {
  const ids = allocations.map(item =>
    Prisma.sql`${item.payableId}::uuid`
  );

  const payables = await tx.$queryRaw(
    Prisma.sql`
      SELECT
        p."id",
        p."status"::text AS "status",
        p."amount" - COALESCE(a.paid, 0) AS outstanding

      FROM "Payable" p

      LEFT JOIN LATERAL (
        SELECT SUM(pa."netAmount") AS paid
        FROM "PayablePaymentAllocationBalance" pa
        WHERE pa."arenaId" = p."arenaId"
          AND pa."payableId" = p."id"
      ) a ON true

      WHERE p."arenaId" = ${actor.arenaId}::uuid
        AND p."id" IN (${Prisma.join(ids)})
    `
  );

  const byId = new Map(
    payables.map(item => [item.id, item])
  );

  for (const allocation of allocations) {
    const payable = byId.get(allocation.payableId);

    if (!payable) {
      throw new Error('Conta a pagar não encontrada');
    }

    if (payable.status !== 'ACTIVE') {
      throw new Error('Conta a pagar cancelada');
    }

    if (
      moneyToCents(allocation.amount) >
      moneyToCents(payable.outstanding.toString())
    ) {
      throw new Error(
        'Valor excede saldo da conta a pagar'
      );
    }
  }
}

// Localiza o pagamento no escopo da arena.

export async function loadExpensePayment(tx, actor, id) {
  const payment = await tx.payablePayment.findUnique({
    where: {
      arenaId_id: {
        arenaId: actor.arenaId,
        id,
      },
    },

    include: expensePaymentInclude,
  });

  if (!payment) {
    throw new Error('Pagamento de despesa não encontrado');
  }

  return payment;
}

// Registrar pagamento de despesa.

export async function payExpense(db, actor, input) {
  const data = parseExpensePaymentCreate(input);

  return withFinancialTransaction(
    db,
    actor,
    ['payables.pay'],

    async tx => {
      let paidAt = null;

      // Data externa considerando o calendário brasileiro.

      if (data.source === 'EXTERNAL') {
        const [date] = await tx.$queryRaw`
          SELECT (
            CAST(${data.paidDate} AS date)::timestamp
            AT TIME ZONE 'America/Sao_Paulo'
          ) AS "paidAt"
        `;

        paidAt = date.paidAt;
      }

      // Reenvio de operação já registrada.

      const previous = await tx.payablePayment.findUnique({
        where: {
          arenaId_operationKey: {
            arenaId: actor.arenaId,
            operationKey: data.operationKey,
          },
        },

        include: expensePaymentInclude,
      });

      if (previous) {
        if (!samePayment(previous, data, actor, paidAt)) {
          throw new Error('Chave de operação já utilizada');
        }

        return serializeExpensePayment(previous);
      }

      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      await validatePayableBalances(
        tx,
        actor,
        data.allocations
      );

      let movement = null;

      // Somente pagamentos pelo caixa geram saída.

      if (data.source === 'CASH_SESSION') {
        const session = await requireExpenseCashSession(
          tx,
          actor,
          data.sessionId
        );

        if (data.method === 'CASH') {
          await ensureCashBalance(
            tx,
            actor,
            session,
            data.amount
          );
        }

        movement = await tx.cashMovement.create({
          data: {
            arenaId: actor.arenaId,
            sessionId: session.id,
            actorId: actor.userId,

            type: 'PAYMENT',
            method: data.method,
            amount: data.amount,

            description: 'Pagamento de despesa',
            operationKey: randomUUID(),
          },
        });

        paidAt = movement.createdAt;
      }

      // Registra o pagamento efetivo.

      const payment = await tx.payablePayment.create({
        data: {
          arenaId: actor.arenaId,
          actorId: actor.userId,

          source: data.source,
          sessionId: data.sessionId,

          cashMovementId: movement?.id ?? null,
          movementType: movement ? 'PAYMENT' : null,

          method: data.method,
          amount: data.amount,
          note: data.note,
          operationKey: data.operationKey,
          paidAt,
        },
      });

      // Distribui o valor entre as despesas selecionadas.

      await tx.payablePaymentAllocation.createMany({
        data: data.allocations.map(item => ({
          arenaId: actor.arenaId,
          paymentId: payment.id,
          payableId: item.payableId,
          amount: item.amount,
        })),
      });

      await auditFinancialOperation(
        tx,
        actor,
        'CREATE',
        'PayablePayment',
        payment.id
      );

      const result = await loadExpensePayment(
        tx,
        actor,
        payment.id
      );

      return serializeExpensePayment(result);
    }
  );
}

// Consultar pagamento individual.

export async function getExpensePayment(
  db,
  actor,
  paymentId
) {
  const id = parseChargeId(paymentId);

  await loadFinancialActor(
    db,
    actor,
    ['payables.read']
  );

  return serializeExpensePayment(
    await loadExpensePayment(db, actor, id)
  );
}

// Consultar histórico de pagamentos de despesas.

export async function listExpensePayments(
  db,
  actor,
  input = {}
) {
  const query = parseExpensePaymentQuery(input);

  await loadFinancialActor(
    db,
    actor,
    ['payables.read']
  );

  const where = {
    arenaId: actor.arenaId,
  };

  // Filtra pagamentos relacionados a uma despesa.

  if (query.payableId) {
    const payable = await db.payable.findUnique({
      where: {
        arenaId_id: {
          arenaId: actor.arenaId,
          id: query.payableId,
        },
      },

      select: {
        id: true,
      },
    });

    if (!payable) {
      throw new Error('Conta a pagar não encontrada');
    }

    where.allocations = {
      some: {
        payableId: query.payableId,
      },
    };
  }

  // Origem e modalidade.

  if (query.source) {
    where.source = query.source;
  }

  if (query.method) {
    where.method = query.method;
  }

  // Período pela data efetiva do pagamento.

  if (query.from || query.to) {
    const from = query.from
      ? query.from.toISOString().slice(0, 10)
      : null;

    const to = query.to
      ? query.to.toISOString().slice(0, 10)
      : null;

    const [period] = await db.$queryRaw`
      SELECT
        (
          CAST(${from} AS date)::timestamp
          AT TIME ZONE 'America/Sao_Paulo'
        ) AS "from",

        (
          (CAST(${to} AS date) + 1)::timestamp
          AT TIME ZONE 'America/Sao_Paulo'
        ) AS "to"
    `;

    where.paidAt = {};

    if (period.from) {
      where.paidAt.gte = period.from;
    }

    if (period.to) {
      where.paidAt.lt = period.to;
    }
  }

  // Consulta paginada.

  const payments = await db.payablePayment.findMany({
    where,

    ...paginationOptions(query.page),

    orderBy: [
      { paidAt: 'desc' },
      { createdAt: 'desc' },
      { id: 'desc' },
    ],

    select: {
      id: true,
      source: true,
      sessionId: true,
      method: true,
      amount: true,
      paidAt: true,
      createdAt: true,

      actor: expensePaymentInclude.actor,

      allocations: expensePaymentInclude.allocations,
    },
  });

  // Preserva valores originais e líquidos.

  const records = payments.map(payment => {
    const allocations = payment.allocations.map(
      serializeAllocationBalance
    );

    return {
      ...payment,

      amount: payment.amount.toFixed(2),

      ...paymentBalanceFields(payment.allocations),

      allocations,

      selectedAllocation: query.payableId
        ? allocations.find(
            item => item.payableId === query.payableId
          ) ?? null
        : null,
    };
  });

  return paginatedResult(
    records,
    query.page,
    'payments'
  );
}