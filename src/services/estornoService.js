import { randomUUID } from 'node:crypto';
import { parseChargeId } from '../validators/cobrancaValidator.js';
import { moneyToCents } from '../validators/caixaValidator.js';
import { parsePaymentReversal } from '../validators/estornoValidator.js';
import { allocationBalance } from './paymentBalanceService.js';
import { withFinancialTransaction, auditFinancialOperation } from './financeiroAccessService.js';
import { requireOperationalSubscription } from './assinaturaService.js';

const include = { allocations: { orderBy: { chargeId: 'asc' } } };

function serialize(reversal) {
  return {
    ...reversal,
    amount: reversal.amount.toFixed(2),
    allocations: reversal.allocations.map(item => ({
      ...item,
      amount: item.amount.toFixed(2),
    })),
  };
}

function sameOperation(previous, paymentId, actor, data) {
  return previous.paymentId === paymentId &&
    previous.actorId === actor.userId &&
    previous.sessionId === data.sessionId &&
    previous.reason === data.reason &&
    moneyToCents(previous.amount.toString()) === moneyToCents(data.amount) &&
    previous.allocations.length === data.allocations.length &&
    previous.allocations.every((allocation, index) =>
      allocation.chargeId === data.allocations[index].chargeId &&
      moneyToCents(allocation.amount.toString()) === moneyToCents(data.allocations[index].amount));
}

export async function reversePayment(db, actor, paymentId, input) {
  const id = parseChargeId(paymentId);
  const data = parsePaymentReversal(input);

  return withFinancialTransaction(db, actor, ['payments.reverse'], tx => reversePaymentInTransaction(tx, actor, id, data));
}

// Uso interno: correções de venda já possuem autorização e transação próprias.
export async function reversePaymentInTransaction(tx, actor, id, data, saleCorrectionId = null) {
  // A chave é verificada antes da sessão e da assinatura; um reenvio
  // da mesma operação não cria outro movimento nem outro estorno.
  const previous = await tx.paymentReversal.findUnique({
    where: { arenaId_operationKey: { arenaId: actor.arenaId, operationKey: data.operationKey } },
    include,
  });
  if (previous) {
    if ((previous.saleCorrectionId ?? null) !== saleCorrectionId || !sameOperation(previous, id, actor, data)) {
      throw new Error('Chave de operação já utilizada');
    }
    return serialize(previous);
  }

  await requireOperationalSubscription(tx, actor.arenaId);

  const payment = await tx.payment.findUnique({
    where: { arenaId_id: { arenaId: actor.arenaId, id } },
    include: {
      allocations: {
        include: { reversals: { select: { amount: true } } },
      },
    },
  });
  if (!payment) throw new Error('Pagamento não encontrado');
  if (payment.saleOrderId && !saleCorrectionId) throw new Error('Estorno de venda exige fluxo da comanda');

  // O caixa original pode estar fechado. O estorno pertence ao
  // caixa aberto deste operador, sem alterar o fechamento anterior.
  const session = await tx.cashSession.findUnique({
    where: { arenaId_id: { arenaId: actor.arenaId, id: data.sessionId } },
  });
  if (!session || session.closedAt) throw new Error('Caixa aberto não encontrado');
  if (session.operatorId !== actor.userId) throw new Error('Caixa pertence a outro operador');

  const originals = new Map(payment.allocations.map(item => [item.chargeId, item]));
  for (const requested of data.allocations) {
    const original = originals.get(requested.chargeId);
    if (!original) throw new Error('Cobrança não pertence ao pagamento');
    if (moneyToCents(requested.amount) > allocationBalance(original).net) {
      throw new Error('Valor excede saldo disponível para estorno');
    }
  }

  // Mesma regra de saldo físico aplicada à sangria e ao fechamento.
  // PIX/cartão podem apresentar saída líquida em um dia posterior.
  if (payment.method === 'CASH') {
    const [balance] = await tx.$queryRaw`
      SELECT (
        s."openingAmount" + COALESCE((
          SELECT SUM(CASE WHEN m."type" IN ('RECEIPT', 'SUPPLY', 'REVERSAL_IN')
            THEN m."amount" ELSE -m."amount" END)
          FROM "CashMovement" m
          WHERE m."arenaId" = s."arenaId" AND m."sessionId" = s."id"
            AND m."method" = 'CASH'
        ), 0) >= ${data.amount}::numeric
      ) AS sufficient
      FROM "CashSession" s
      WHERE s."arenaId" = ${actor.arenaId}::uuid AND s."id" = ${session.id}::uuid
    `;
    if (balance?.sufficient !== true) throw new Error('Saldo em dinheiro insuficiente para estorno');
  }

  const movement = await tx.cashMovement.create({
    data: {
      arenaId: actor.arenaId,
      sessionId: session.id,
      actorId: actor.userId,
      type: 'REVERSAL_OUT',
      method: payment.method,
      amount: data.amount,
      originalMovementId: payment.cashMovementId,
      description: 'Estorno de recebimento',
      reason: data.reason,
      operationKey: randomUUID(),
    },
  });

  // Alocações são inseridas após o cabeçalho; as constraints
  // diferidas verificam total, vínculo e limites no commit.
  const reversal = await tx.paymentReversal.create({
    data: {
      arenaId: actor.arenaId,
      paymentId: payment.id,
      saleCorrectionId,
      sessionId: session.id,
      actorId: actor.userId,
      cashMovementId: movement.id,
      movementType: 'REVERSAL_OUT',
      method: payment.method,
      amount: data.amount,
      reason: data.reason,
      operationKey: data.operationKey,
    },
  });

  await tx.paymentReversalAllocation.createMany({
    data: data.allocations.map(item => ({
      arenaId: actor.arenaId,
      reversalId: reversal.id,
      paymentId: payment.id,
      chargeId: item.chargeId,
      amount: item.amount,
    })),
  });

  await auditFinancialOperation(tx, actor, 'REVERSE', 'PaymentReversal', reversal.id, data.reason);

  const saved = await tx.paymentReversal.findUnique({
    where: { arenaId_id: { arenaId: actor.arenaId, id: reversal.id } },
    include,
  });
  return serialize(saved);
}
