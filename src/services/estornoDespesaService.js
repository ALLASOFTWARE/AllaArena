import { randomUUID } from 'node:crypto';

import {
  parseExpensePaymentReversal,
} from '../validators/pagamentoDespesaValidator.js';

import { parseChargeId } from '../validators/cobrancaValidator.js';
import { moneyToCents } from '../validators/caixaValidator.js';

import {
  withFinancialTransaction,
  auditFinancialOperation,
} from './financeiroAccessService.js';

import {
  requireOperationalSubscription,
} from './assinaturaService.js';

import {
  allocationBalance,
} from './paymentBalanceService.js';

import {
  loadExpensePayment,
  requireExpenseCashSession,
  sameExpenseAllocations,
  serializeExpenseReversal,
} from './pagamentoDespesaService.js';

const include = {
  actor: {
    select: {
      id: true,
      name: true,
    },
  },

  allocations: {
    orderBy: {
      payableId: 'asc',
    },
  },
};

// Proteção contra duplicidade.

function sameReversal(previous, data, actor, paymentId) {
  return (
    previous.paymentId === paymentId &&
    previous.actorId === actor.userId &&
    previous.sessionId === data.sessionId &&
    previous.reason === data.reason &&

    moneyToCents(previous.amount.toString()) ===
      moneyToCents(data.amount) &&

    sameExpenseAllocations(
      previous.allocations,
      data.allocations
    )
  );
}

// Verifica quanto ainda pode ser estornado.

function validateReversalAllocations(payment, allocations) {
  const originals = new Map(
    payment.allocations.map(item => [
      item.payableId,
      item,
    ])
  );

  for (const requested of allocations) {
    const original = originals.get(
      requested.payableId
    );

    if (!original) {
      throw new Error(
        'Conta não pertence ao pagamento'
      );
    }

    const available = allocationBalance(original).net;

    if (moneyToCents(requested.amount) > available) {
      throw new Error(
        'Valor excede saldo disponível para estorno'
      );
    }
  }
}

// Registrar estorno de pagamento de despesa.

export async function reverseExpensePayment(
  db,
  actor,
  paymentId,
  input
) {
  const id = parseChargeId(paymentId);
  const data = parseExpensePaymentReversal(input);

  return withFinancialTransaction(
    db,
    actor,
    ['payables.reverse'],

    async tx => {
      // Verifica operação já registrada.

      const previous =
        await tx.payablePaymentReversal.findUnique({
          where: {
            arenaId_operationKey: {
              arenaId: actor.arenaId,
              operationKey: data.operationKey,
            },
          },

          include,
        });

      if (previous) {
        if (!sameReversal(previous, data, actor, id)) {
          throw new Error(
            'Chave de operação já utilizada'
          );
        }

        return serializeExpenseReversal(previous);
      }

      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      // Localiza pagamento original.

      const payment = await loadExpensePayment(
        tx,
        actor,
        id
      );

      validateReversalAllocations(
        payment,
        data.allocations
      );

      let movement = null;

      // Estorno pelo caixa gera entrada no caixa atual.

      if (payment.source === 'CASH_SESSION') {
        if (!data.sessionId) {
          throw new Error(
            'Caixa aberto não encontrado'
          );
        }

        const session = await requireExpenseCashSession(
          tx,
          actor,
          data.sessionId
        );

        movement = await tx.cashMovement.create({
          data: {
            arenaId: actor.arenaId,
            sessionId: session.id,
            actorId: actor.userId,

            type: 'REVERSAL_IN',
            method: payment.method,
            amount: data.amount,

            originalMovementId: payment.cashMovementId,

            description: 'Estorno de pagamento de despesa',

            reason:
              data.reason ??
              'Estorno de pagamento de despesa',

            operationKey: randomUUID(),
          },
        });
      } else if (data.sessionId !== null) {
        throw new Error(
          'Estorno externo não pode movimentar o caixa'
        );
      }

      // Preserva o pagamento original.

      const reversal =
        await tx.payablePaymentReversal.create({
          data: {
            arenaId: actor.arenaId,
            paymentId: payment.id,
            actorId: actor.userId,

            source: payment.source,
            method: payment.method,
            amount: data.amount,

            sessionId: movement?.sessionId ?? null,
            cashMovementId: movement?.id ?? null,
            movementType: movement ? 'REVERSAL_IN' : null,

            reason: data.reason,
            operationKey: data.operationKey,

            ...(movement
              ? { createdAt: movement.createdAt }
              : {}),
          },
        });

      // Registra as alocações compensatórias.

      await tx.payablePaymentReversalAllocation.createMany({
        data: data.allocations.map(item => ({
          arenaId: actor.arenaId,
          reversalId: reversal.id,
          paymentId: payment.id,
          payableId: item.payableId,
          amount: item.amount,
        })),
      });

      // Auditoria financeira.

      await auditFinancialOperation(
        tx,
        actor,
        'REVERSE',
        'PayablePaymentReversal',
        reversal.id,
        data.reason
      );

      const result =
        await tx.payablePaymentReversal.findUniqueOrThrow({
          where: {
            arenaId_id: {
              arenaId: actor.arenaId,
              id: reversal.id,
            },
          },

          include,
        });

      return serializeExpenseReversal(result);
    }
  );
}