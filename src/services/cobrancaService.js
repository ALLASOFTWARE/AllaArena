import { sumNetAllocations } from './paymentBalanceService.js';
import { Prisma } from '@prisma/client';
import {
  parseChargeId,
  parseChargeCreate,
  parseChargeCancellation,
  parseChargeQuery,
} from '../validators/cobrancaValidator.js';

import {
  parseMoney,
  moneyToCents,
  centsToMoney,
} from '../validators/caixaValidator.js';

import {
  paginationOptions,
  paginatedResult,
} from '../utils/pagination.js';

import {
  loadFinancialActor,
  withFinancialTransaction,
  auditFinancialOperation,
} from './financeiroAccessService.js';

import {
  requireOperationalSubscription,
} from './assinaturaService.js';

import { requireFiadoCapacity } from './fiadoService.js';

// Campos retornados nas consultas

export const chargeSelect = {
  allocations: { select: { amount: true, reversals: { select: { amount: true } } } },
  id: true,
  originId: true,
  originKind: true,
  clientId: true,

  category: true,
  description: true,
  installment: true,
  amount: true,

  competenceDate: true,
  dueDate: true,

  status: true,
  version: true,

  canceledAt: true,
  canceledById: true,
  cancelReason: true,

  createdAt: true,
  updatedAt: true,

  client: {
    select: {
      id: true,
      name: true,
      active: true,
    },
  },

  canceledBy: {
    select: {
      id: true,
      name: true,
    },
  },

  origin: {
    select: {
      id: true,
      kind: true,
      membershipId: true,
      lessonEnrollmentId: true,
      lessonSessionDate: true,
      lessonStartMinute: true,
      createdAt: true,

      createdBy: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  },
};

// Data civil utilizada para verificar vencimentos

function todayInBrazil() {
  const parts = new Intl.DateTimeFormat(
    'en-CA',
    {
      timeZone: 'America/Sao_Paulo',

      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }
  ).formatToParts(new Date());

  const fields = Object.fromEntries(
    parts.map(part => [
      part.type,
      part.value,
    ])
  );

  return new Date(
    `${fields.year}-${fields.month}-${fields.day}T00:00:00.000Z`
  );
}

export function serializeCharge(charge, today = todayInBrazil()) {
  const paid = sumNetAllocations(charge.allocations);
  const total = moneyToCents(charge.amount.toString());
  const canceled = charge.status === 'CANCELED';
  const outstanding = canceled ? 0n : total - paid;
  const isOverdue = Boolean(!canceled && outstanding > 0n && charge.dueDate && charge.dueDate < today);
  const { allocations, ...fields } = charge;
  return { ...fields, hasPaymentHistory: allocations.length > 0, amount: centsToMoney(total), paidAmount: centsToMoney(paid),
    outstandingAmount: centsToMoney(outstanding), isOverdue,
    financialStatus: canceled ? 'CANCELED' : outstanding === 0n ? 'PAID' : paid > 0n ? 'PARTIAL' : isOverdue ? 'OVERDUE' : 'PENDING' };
}

// Cadastro de cobrança avulsa

export async function createManualCharge(
  db,
  actor,
  input
) {
  const data = parseChargeCreate(input);


  return withFinancialTransaction(
    db,
    actor,
    ['charges.create'],
    async tx => {
      // Verifica se esta operação já foi registrada.

      const previous = await tx.chargeOrigin.findUnique({
        where: {
          arenaId_operationKey: {
            arenaId: actor.arenaId,
            operationKey: data.operationKey,
          },
        },

        select: {
          kind: true,
          createdById: true,

          charges: {
            select: chargeSelect,
          },
        },
      });

      if (previous) {
        const charge = previous.charges[0];

        const sameOperation =
          previous.kind === 'MANUAL' &&
          previous.createdById === actor.userId &&
          previous.charges.length === 1 &&
          charge.clientId === data.clientId &&
          charge.description === data.description &&

          moneyToCents(
            charge.amount.toString()
          ) === moneyToCents(data.amount) &&

          charge.competenceDate.getTime() ===
            data.competenceDate.getTime() &&

          charge.dueDate?.getTime() ===
            data.dueDate?.getTime();

        if (!sameOperation) {
          throw new Error(
            'Chave de operação já utilizada'
          );
        }

        return serializeCharge(charge);
      }

      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      // Valida cliente, limite e saldo real de fiado sob os bloqueios
      // da transação. A operação idempotente é tratada antes desta regra.
      const client = await requireFiadoCapacity(tx, {
        arenaId: actor.arenaId,
        clientId: data.clientId,
        amount: data.amount,
      });

      // Cria a origem da cobrança.

      const origin = await tx.chargeOrigin.create({
        data: {
          arenaId: actor.arenaId,

          kind: 'MANUAL',

          operationKey: data.operationKey,

          createdById: actor.userId,
        },
      });

      // Registra a obrigação financeira.

      const charge = await tx.charge.create({
        data: {
          arenaId: actor.arenaId,

          originId: origin.id,

          originKind: 'MANUAL',

          clientId: client.id,

          debtorKey: client.id,

          installment: 1,

          category: 'OTHER',

          description: data.description,

          amount: data.amount,

          competenceDate: data.competenceDate,

          dueDate: data.dueDate,
        },

        select: chargeSelect,
      });

      await auditFinancialOperation(
        tx,
        actor,
        'CREATE',
        'Charge',
        charge.id
      );

      return serializeCharge(charge);
    }
  );
}

// Listagem de contas a receber

export async function listCharges(
  db,
  actor,
  input = {}
) {

  const query = parseChargeQuery(input);

  await loadFinancialActor(
    db,
    actor,
    ['charges.read']
  );

  const today = todayInBrazil();

  // A agregação e todos os filtros precedem LIMIT/OFFSET no PostgreSQL.
  const conditions = [Prisma.sql`c."arenaId" = ${actor.arenaId}::uuid`];
  if (query.clientId) conditions.push(Prisma.sql`c."clientId" = ${query.clientId}::uuid`);
  if (query.category) conditions.push(Prisma.sql`c."category"::text = ${query.category}`);
  if (query.from) conditions.push(Prisma.sql`c."competenceDate" >= ${query.from}::date`);
  if (query.to) conditions.push(Prisma.sql`c."competenceDate" <= ${query.to}::date`);
  if (query.search) {
    const term = `%${query.search.replace(/[\\%_]/g, '\\$&')}%`;
    conditions.push(Prisma.sql`(c."description" ILIKE ${term} OR cl."name" ILIKE ${term})`);
  }
  if (query.status === 'CANCELED') conditions.push(Prisma.sql`c."status" = 'CANCELED'`);
  if (['OPEN', 'OVERDUE', 'PARTIAL', 'PAID'].includes(query.status)) conditions.push(Prisma.sql`c."status" = 'ACTIVE'`);
  if (['OPEN', 'OVERDUE', 'PARTIAL'].includes(query.status)) conditions.push(Prisma.sql`COALESCE(a.paid, 0) < c."amount"`);
  if (query.status === 'OVERDUE') conditions.push(Prisma.sql`c."dueDate" < ${today}::date`);
  if (query.status === 'PARTIAL') conditions.push(Prisma.sql`COALESCE(a.paid, 0) > 0`);
  if (query.status === 'PAID') conditions.push(Prisma.sql`COALESCE(a.paid, 0) = c."amount"`);
  const ids = await db.$queryRaw(Prisma.sql`
    SELECT c."id" FROM "Charge" c
    LEFT JOIN "Client" cl ON cl."arenaId" = c."arenaId" AND cl."id" = c."clientId"
    LEFT JOIN LATERAL (SELECT SUM(pa."netAmount") AS paid FROM "PaymentAllocationBalance" pa
      WHERE pa."arenaId" = c."arenaId" AND pa."chargeId" = c."id") a ON true
    WHERE ${Prisma.join(conditions, ' AND ')}
    ORDER BY c."createdAt" DESC, c."id" DESC
    LIMIT 51 OFFSET ${(query.page - 1) * 50}`);
  const charges = await db.charge.findMany({
    where: { arenaId: actor.arenaId, id: { in: ids.map(item => item.id) } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: chargeSelect,
  });

  return paginatedResult(
    charges.map(charge =>
      serializeCharge(charge, today)
    ),

    query.page,

    'charges'
  );
}

// Consulta individual

export async function getCharge(
  db,
  actor,
  chargeId
) {

  const id = parseChargeId(chargeId);

  await loadFinancialActor(
    db,
    actor,
    ['charges.read']
  );

  const charge = await db.charge.findUnique({
    where: {
      arenaId_id: {
        arenaId: actor.arenaId,
        id,
      },
    },

    select: chargeSelect,
  });

  if (!charge) {
    throw new Error(
      'Cobrança não encontrada'
    );
  }

  return serializeCharge(charge);
}

// Cancelamento de cobrança avulsa

export async function cancelManualCharge(
  db,
  actor,
  chargeId,
  input
) {

  const id = parseChargeId(chargeId);

  const data = parseChargeCancellation(input);

  return withFinancialTransaction(
    db,
    actor,
    ['charges.cancel'],
    async tx => {
      // Proteção contra cancelamento duplicado.

      const previous = await tx.charge.findUnique({
        where: {
          arenaId_cancelKey: {
            arenaId: actor.arenaId,
            cancelKey: data.cancelKey,
          },
        },

        select: chargeSelect,
      });

      if (previous) {
        const sameOperation =
          previous.id === id &&
          previous.canceledById === actor.userId &&
          previous.cancelReason === data.cancelReason;

        if (!sameOperation) {
          throw new Error(
            'Chave de operação já utilizada'
          );
        }

        return serializeCharge(previous);
      }

      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      const charge = await tx.charge.findUnique({
        where: {
          arenaId_id: {
            arenaId: actor.arenaId,
            id,
          },
        },
      });

      if (!charge) {
        throw new Error(
          'Cobrança não encontrada'
        );
      }

      if (charge.originKind !== 'MANUAL') {
        throw new Error(
          'O cancelamento deve ser realizado no módulo de origem'
        );
      }

      if (charge.status === 'CANCELED') {
        throw new Error(
          'Cobrança já cancelada'
        );
      }

      if (await tx.paymentAllocation.count({ where: { arenaId: actor.arenaId, chargeId: id } })) {
        throw new Error('Cobrança com recebimentos não pode ser cancelada');
      }

      const canceled = await tx.charge.update({
        where: {
          arenaId_id: {
            arenaId: actor.arenaId,
            id,
          },
        },

        data: {
          status: 'CANCELED',

          version: {
            increment: 1,
          },

          canceledAt: new Date(),

          canceledById: actor.userId,

          cancelReason: data.cancelReason,

          cancelKey: data.cancelKey,
        },

        select: chargeSelect,
      });

      await auditFinancialOperation(
        tx,
        actor,
        'CANCEL',
        'Charge',
        id,
        data.cancelReason
      );

      return serializeCharge(canceled);
    }
  );
}

// Resumo financeiro das cobranças

export async function getChargeSummary(
  db,
  actor,
  input = {}
) {
  const query = parseChargeQuery(input);

  await loadFinancialActor(
    db,
    actor,
    ['charges.read']
  );

  // Valida o cliente dentro da arena atual.

  if (query.clientId) {
    const client = await db.client.findUnique({
      where: {
        arenaId_id: {
          arenaId: actor.arenaId,
          id: query.clientId,
        },
      },

      select: {
        id: true,
      },
    });

    if (!client) {
      throw new Error(
        'Cliente não encontrado'
      );
    }
  }

  const today = todayInBrazil()
    .toISOString()
    .slice(0, 10);

  // O resumo considera todos os registros filtrados.
  // Não utiliza paginação nem filtro de situação.

  const conditions = [
    Prisma.sql`
      c."arenaId" = ${actor.arenaId}::uuid
    `,
  ];

  if (query.clientId) {
    conditions.push(
      Prisma.sql`
        c."clientId" = ${query.clientId}::uuid
      `
    );
  }

  if (query.category) {
    conditions.push(
      Prisma.sql`
        c."category"::text = ${query.category}
      `
    );
  }

  if (query.from) {
    conditions.push(
      Prisma.sql`
        c."competenceDate" >=
          ${query.from.toISOString().slice(0, 10)}::date
      `
    );
  }

  if (query.to) {
    conditions.push(
      Prisma.sql`
        c."competenceDate" <=
          ${query.to.toISOString().slice(0, 10)}::date
      `
    );
  }

  if (query.search) {
    const term = `%${query.search.replace(
      /[\\%_]/g,
      '\\$&'
    )}%`;

    conditions.push(
      Prisma.sql`
        (
          c."description" ILIKE ${term}
          OR cl."name" ILIKE ${term}
        )
      `
    );
  }

  const [summary] = await db.$queryRaw(
    Prisma.sql`
      WITH balances AS (
        SELECT
          c."status",
          c."category",
          c."dueDate",

          c."amount" AS total,

          COALESCE(a.paid, 0) AS paid,

          CASE
            WHEN c."status" = 'CANCELED'
              THEN 0
            ELSE
              c."amount" - COALESCE(a.paid, 0)
          END AS outstanding

        FROM "Charge" c

        LEFT JOIN "Client" cl
          ON cl."arenaId" = c."arenaId"
          AND cl."id" = c."clientId"

        LEFT JOIN LATERAL (
          SELECT
            SUM(pa."netAmount") AS paid

          FROM "PaymentAllocationBalance" pa

          WHERE
            pa."arenaId" = c."arenaId"
            AND pa."chargeId" = c."id"
        ) a ON true

        WHERE
          ${Prisma.join(conditions, ' AND ')}
      )

      SELECT

        COUNT(*) AS "totalCount",

        COUNT(*) FILTER (
          WHERE "status" = 'ACTIVE'
            AND outstanding > 0
        ) AS "openCount",

        COUNT(*) FILTER (
          WHERE "status" = 'ACTIVE'
            AND outstanding > 0
            AND paid > 0
        ) AS "partialCount",

        COUNT(*) FILTER (
          WHERE "status" = 'ACTIVE'
            AND outstanding > 0
            AND "dueDate" < ${today}::date
        ) AS "overdueCount",

        COUNT(*) FILTER (
          WHERE "status" = 'ACTIVE'
            AND outstanding = 0
        ) AS "paidCount",

        COUNT(*) FILTER (
          WHERE "status" = 'CANCELED'
        ) AS "canceledCount",

        COALESCE(
          SUM(total) FILTER (
            WHERE "status" = 'ACTIVE'
          ),
          0
        ) AS "totalAmount",

        COALESCE(
          SUM(paid) FILTER (
            WHERE "status" = 'ACTIVE'
          ),
          0
        ) AS "paidAmount",

        COALESCE(
          SUM(outstanding),
          0
        ) AS "outstandingAmount",

        COALESCE(
          SUM(outstanding) FILTER (
            WHERE "status" = 'ACTIVE'
              AND "dueDate" < ${today}::date
          ),
          0
        ) AS "overdueAmount",

        COALESCE(
          SUM(outstanding) FILTER (
            WHERE "category" IN (
              'MEMBERSHIP',
              'TUITION'
            )
          ),
          0
        ) AS "monthlyOutstandingAmount",

        COALESCE(
          SUM(outstanding) FILTER (
            WHERE "category" NOT IN (
              'MEMBERSHIP',
              'TUITION'
            )
          ),
          0
        ) AS "nonMonthlyOutstandingAmount"

      FROM balances
    `
  );

  const formatMoney = value =>
    centsToMoney(
      moneyToCents(value.toString())
    );

  return {
    totalCount:
      Number(summary.totalCount),

    openCount:
      Number(summary.openCount),

    partialCount:
      Number(summary.partialCount),

    overdueCount:
      Number(summary.overdueCount),

    paidCount:
      Number(summary.paidCount),

    canceledCount:
      Number(summary.canceledCount),

    totalAmount:
      formatMoney(summary.totalAmount),

    paidAmount:
      formatMoney(summary.paidAmount),

    outstandingAmount:
      formatMoney(
        summary.outstandingAmount
      ),

    overdueAmount:
      formatMoney(
        summary.overdueAmount
      ),

    monthlyOutstandingAmount:
      formatMoney(
        summary.monthlyOutstandingAmount
      ),

    nonMonthlyOutstandingAmount:
      formatMoney(
        summary.nonMonthlyOutstandingAmount
      ),
  };
}
