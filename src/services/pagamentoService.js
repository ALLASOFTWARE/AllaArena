import { sumNetAllocations, serializeAllocationBalance, paymentBalanceFields } from './paymentBalanceService.js';
import { randomUUID } from 'node:crypto';

import {
  parsePaymentCreate,
} from '../validators/pagamentoValidator.js';

import {
  moneyToCents,
} from '../validators/caixaValidator.js';

import {
  parseChargeId,
} from '../validators/cobrancaValidator.js';

import {
  withFinancialTransaction,
  loadFinancialActor,
  auditFinancialOperation,
} from './financeiroAccessService.js';

import {
  requireOperationalSubscription,
} from './assinaturaService.js';

const include = {
  allocations: {
    orderBy: { chargeId: 'asc' },
    include: { reversals: { select: { amount: true } } },
  },
  reversals: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: {
      actor: { select: { id: true, name: true } },
      allocations: { orderBy: { chargeId: 'asc' } },
    },
  },
};

// Serialização dos valores financeiros

function serialize(payment) {
  const { allocations, reversals, ...fields } = payment;
  return {
    ...fields,
    amount: payment.amount.toFixed(2),
    tenderedAmount: payment.tenderedAmount.toFixed(2),
    changeAmount: payment.changeAmount.toFixed(2),
    ...paymentBalanceFields(allocations),
    allocations: allocations.map(serializeAllocationBalance),
    reversals: reversals.map(reversal => ({
      ...reversal,
      amount: reversal.amount.toFixed(2),
      allocations: reversal.allocations.map(item => ({
        ...item, amount: item.amount.toFixed(2),
      })),
    })),
  };
}

// Compatibilidade com recebimentos anteriores.
// Nos novos recebimentos, o cliente é identificado
// pelas próprias cobranças.

function samePayer(previous, data) {
  if (previous.payerClientId == null) {
    return (
      data.payerClientId == null &&
      previous.payerName === data.payerName
    );
  }

  if (
    data.payerClientId != null &&
    previous.payerClientId !== data.payerClientId
  ) {
    return false;
  }

  if (
    previous.payerName != null &&
    previous.payerName !== data.payerName
  ) {
    return false;
  }

  return true;
}

// Proteção contra pagamentos duplicados

function same(previous, data, actor) {
  return (
    previous.actorId === actor.userId &&

    previous.sessionId === data.sessionId &&

    samePayer(previous, data) &&

    previous.method === data.method &&

    previous.note === data.note &&

    [
      'amount',
      'tenderedAmount',
      'changeAmount',
    ].every(
      key =>
        moneyToCents(previous[key].toString()) ===
        moneyToCents(data[key])
    ) &&

    previous.allocations.length ===
      data.allocations.length &&

    previous.allocations.every(
      (allocation, index) =>
        allocation.chargeId ===
          data.allocations[index].chargeId &&

        moneyToCents(
          allocation.amount.toString()
        ) ===
          moneyToCents(
            data.allocations[index].amount
          )
    )
  );
}

// Registrar recebimento

export async function receivePayment(
  db,
  actor,
  input
) {
  const data = parsePaymentCreate(input);

  return withFinancialTransaction(
    db,
    actor,
    ['payments.receive'],
    async tx => {

      // Verifica operação já registrada.

      const previous =
        await tx.payment.findUnique({
          where: {
            arenaId_operationKey: {
              arenaId: actor.arenaId,
              operationKey: data.operationKey,
            },
          },

          include,
        });

      if (previous) {
        if (!same(previous, data, actor)) {
          throw new Error(
            'Chave de operação já utilizada'
          );
        }

        return serialize(previous);
      }

      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      // Verifica a sessão de caixa.

      const session =
        await tx.cashSession.findUnique({
          where: {
            arenaId_id: {
              arenaId: actor.arenaId,
              id: data.sessionId,
            },
          },
        });

      if (!session || session.closedAt) {
        throw new Error(
          'Caixa aberto não encontrado'
        );
      }

      if (session.operatorId !== actor.userId) {
        throw new Error(
          'Caixa pertence a outro operador'
        );
      }

      // Identifica o cliente pelas cobranças.

      let clientId = null;

      for (const allocation of data.allocations) {

        const charge =
          await tx.charge.findUnique({
            where: {
              arenaId_id: {
                arenaId: actor.arenaId,
                id: allocation.chargeId,
              },
            },

            include: {
              allocations: {
                select: {
                  amount: true,
                  reversals: { select: { amount: true } },
                },
              },
            },
          });

        if (!charge) {
          throw new Error(
            'Cobrança não encontrada'
          );
        }

        if (charge.status !== 'ACTIVE') {
          throw new Error(
            'Cobrança cancelada'
          );
        }

        if (!charge.clientId) {
          throw new Error(
            'Cobrança sem cliente cadastrado'
          );
        }

        if (
          clientId !== null &&
          clientId !== charge.clientId
        ) {
          throw new Error(
            'Selecione cobranças do mesmo cliente'
          );
        }

        clientId = charge.clientId;

        const paid = sumNetAllocations(charge.allocations);

        const outstanding =
          moneyToCents(
            charge.amount.toString()
          ) - paid;

        if (
          moneyToCents(allocation.amount) >
          outstanding
        ) {
          throw new Error(
            'Valor excede saldo da cobrança'
          );
        }
      }

      // Compatibilidade com o frontend anterior.
      // Um cliente informado externamente não pode
      // substituir o cliente real das cobranças.

      if (
        data.payerClientId != null &&
        data.payerClientId !== clientId
      ) {
        throw new Error(
          'Cliente do pagamento não corresponde às cobranças'
        );
      }

      // Registra a entrada efetiva no caixa.

      const movement =
        await tx.cashMovement.create({
          data: {
            arenaId: actor.arenaId,

            sessionId: session.id,

            actorId: actor.userId,

            type: 'RECEIPT',

            method: data.method,

            amount: data.amount,

            operationKey: randomUUID(),
          },
        });

      // Registra o pagamento e suas alocações.

      const payment = await tx.payment.create({
        data: {
          arenaId: actor.arenaId,

          sessionId: session.id,

          actorId: actor.userId,

          cashMovementId: movement.id,

          payerClientId: clientId,

          payerName: null,

          method: data.method,

          amount: data.amount,

          tenderedAmount: data.tenderedAmount,

          changeAmount: data.changeAmount,

          note: data.note,

          operationKey: data.operationKey,

          allocations: {
            create: data.allocations.map(
              allocation => ({
                chargeId: allocation.chargeId,
                amount: allocation.amount,
              })
            ),
          },
        },

        include,
      });

      // Registra auditoria financeira.

      await auditFinancialOperation(
        tx,
        actor,
        'CREATE',
        'Payment',
        payment.id
      );

      return serialize(payment);
    }
  );
}

// Consultar recebimento

export async function getPayment(
  db,
  actor,
  paymentId
) {
  const id = parseChargeId(paymentId);

  await loadFinancialActor(
    db,
    actor,
    ['payments.read']
  );

  const payment = await db.payment.findUnique({
    where: {
      arenaId_id: {
        arenaId: actor.arenaId,
        id,
      },
    },

    include,
  });

  if (!payment) {
    throw new Error(
      'Pagamento não encontrado'
    );
  }

  return serialize(payment);
}
