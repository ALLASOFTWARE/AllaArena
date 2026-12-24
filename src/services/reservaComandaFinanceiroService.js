import {billReservation} from './reservaFinanceiroService.js';
import {receivePayment} from './pagamentoService.js';
import {moneyToCents, centsToMoney} from '../validators/caixaValidator.js';
import {createHash} from 'node:crypto';
import {reservationOrigin} from './reservaFinanceiroService.js';
import {serializeCharge} from './cobrancaService.js';

export async function reservationCheckout(
  tx, actor, reservationId, fail
) {
  const reservation = await tx.courtReservation.findUnique({
    where: {
      arenaId_id: {
        arenaId: actor.arenaId,
        id: reservationId,
      },
    },
  });

  if (!reservation || reservation.canceledAt)
    fail(409, 'Reserva indisponível');

  const origin = await reservationOrigin(tx, actor, reservationId);
  const charge = origin?.charges[0] ?? null;

  if (origin && (!charge || charge.status !== 'ACTIVE'))
    fail(409, 'Cobrança da reserva incompatível');

  const billing = charge ? serializeCharge(charge) : null;
  const amount = reservation.amount.toFixed(2);

  if (billing && (
    billing.amount !== amount ||
    billing.clientId !== reservation.clientId
  )) {
    fail(409, 'Dados financeiros da reserva incompatíveis');
  }

  const snapshot = {
    reservationId,
    reservationVersion: reservation.version,
    clientId: reservation.clientId,
    amount,
    billed: Boolean(charge),
    paidAmount: billing?.paidAmount ?? '0.00',
    outstandingAmount: billing?.outstandingAmount ?? amount,
  };

  const fingerprint = createHash('sha256')
    .update(JSON.stringify({
      ...snapshot,
      chargeId: charge?.id ?? null,
      chargeVersion: charge?.version ?? null,
    }))
    .digest('hex');

  return {
    ...snapshot,
    fingerprint,
  };
}

export async function settleRental(tx, actor, context, order, input, fail) {
  if (!order.reservationId) {
    if (input) fail(400, 'Comanda sem reserva vinculada');
    return {};
  }

  const permissions = [
    'reservations.read', 'reservations.manage',
    'courts.read', 'charges.read',
  ];

  if (permissions.some(p => !context.permissions.includes(p))) {
    fail(403, 'Acesso negado');
  }

  if (!input) fail(400, 'Confirme o saldo do aluguel');

  const snapshot = await reservationCheckout(
    tx, actor, order.reservationId, fail
  );

  if (snapshot.fingerprint !== input.fingerprint) {
    fail(409, 'Saldo da reserva alterado. Atualize os dados');
  }

  const balance = moneyToCents(snapshot.outstandingAmount);
  const paid = input.payment ? moneyToCents(input.payment.amount) : 0n;

  if (paid > balance) fail(400, 'Pagamento superior ao saldo do aluguel');

  if (snapshot.clientId && input.clientId &&
      snapshot.clientId !== input.clientId) {
    fail(409, 'Cliente diferente do cliente da reserva');
  }

  const clientId = snapshot.clientId ?? input.clientId;

  if (balance > 0n && !clientId) {
    fail(400, 'Selecione um cliente para o aluguel');
  }

  if (paid < balance) {
    if (!context.permissions.includes('sales.fiado')) {
      fail(403, 'Fiado não autorizado');
    }
    if (!input.fiado) fail(400, 'Confirme o saldo do aluguel em aberto');
  }

  if (paid > 0n && !context.permissions.includes('payments.receive')) {
    fail(403, 'Recebimento não autorizado');
  }

  let chargeId = null;
  let paymentId = null;

  const origin = await reservationOrigin(tx, actor, order.reservationId);
  chargeId = origin?.charges[0]?.id ?? null;

  if (!snapshot.billed && balance > 0n) {
    if (!context.permissions.includes('charges.create')) {
      fail(403, 'Cobrança não autorizada');
    }

    try {
      const result = await billReservation(
        {$transaction: fn => fn(tx)},
        actor, order.reservationId, {
          expectedVersion: snapshot.reservationVersion,
          clientId,
          fiado: paid < balance,
          payment: input.payment,
        }
      );
      chargeId = result.charge.id;
    } catch (error) {
      if ([400,403,404,409].includes(error.status)) {
        fail(error.status, error.message);
      }
      throw error;
    }

    if (paid > 0n) {
      const payment = await tx.payment.findUniqueOrThrow({
        where: {arenaId_operationKey: {
          arenaId: actor.arenaId,
          operationKey: 'reservation_payment_' + order.reservationId,
        }},
      });
      paymentId = payment.id;
    }
  } else if (paid > 0n) {
    const session = await tx.cashSession.findFirst({
      where: {
        arenaId: actor.arenaId,
        operatorId: actor.userId,
        closedAt: null,
      },
    });

    if (!session) fail(409, 'Abra um caixa antes de receber');

    const payment = await receivePayment(
      {$transaction: fn => fn(tx)},
      actor, {
        ...input.payment,
        sessionId: session.id,
        payerClientId: clientId,
        operationKey: 'reservation_checkout_' + order.id,
        allocations: [{chargeId, amount: centsToMoney(paid)}],
      }
    );

    paymentId = payment.id;
  }

  return {
    rentalBalanceAtClose: snapshot.outstandingAmount,
    rentalPaidAtClose: centsToMoney(paid),
    rentalChargeId: chargeId,
    rentalPaymentId: paymentId,
  };
}

import {allocationBalance} from './paymentBalanceService.js';
import {reversePaymentInTransaction} from './estornoService.js';
import {parsePaymentReversal} from '../validators/estornoValidator.js';

export async function planRentalRefund(tx, actor, context, order, fail) {
  if (!order.reservationId) return null;

  const required = [
    'reservations.read',
    'reservations.manage',
    'courts.read',
    'charges.read',
  ];

  if (required.some(p => !context.permissions.includes(p))) {
    fail(403, 'Acesso negado');
  }

  if (!order.rentalPaymentId) return null;

  const payment = await tx.payment.findUnique({
    where: {
      arenaId_id: {
        arenaId: actor.arenaId,
        id: order.rentalPaymentId,
      },
    },
    include: {
      allocations: {
        include: {
          reversals: {select: {amount:true}},
        },
      },
    },
  });

  if (!payment || payment.saleOrderId ||
      payment.allocations.length !== 1 ||
      payment.amount.toFixed(2) !== order.rentalPaidAtClose.toFixed(2)) {
    fail(409, 'Pagamento do aluguel incompatível');
  }

  const allocation = payment.allocations[0];

  if (allocation.chargeId !== order.rentalChargeId ||
      allocation.amount.toFixed(2) !== payment.amount.toFixed(2)) {
    fail(409, 'Alocação do aluguel incompatível');
  }

  const balance = allocationBalance(allocation);

  if (balance.net === 0n) return null;

  if (!context.permissions.includes('payments.reverse')) {
    fail(403, 'Estorno do aluguel não autorizado');
  }

  return {
    paymentId: payment.id,
    chargeId: allocation.chargeId,
    method: payment.method,
    amount: centsToMoney(balance.net),
  };
}

export async function executeRentalRefund(
  tx, actor, order, rental, session, reason
) {
  if (!rental) {
    return {
      rentalRefundedAmount:'0.00',
      rentalReversalId:null,
    };
  }

  const reversal = await reversePaymentInTransaction(
    tx,actor,rental.paymentId,
    parsePaymentReversal({
      sessionId:session.id,
      reason,
      operationKey:'sale_rental_correction_' + order.id,
      allocations:[{
        chargeId:rental.chargeId,
        amount:rental.amount,
      }],
    })
  );

  return {
    rentalRefundedAmount: rental.amount,
    rentalReversalId: reversal.id,
  };
}
