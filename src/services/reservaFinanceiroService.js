import { createHash } from 'node:crypto';

import {
  withFinancialTransaction, auditFinancialOperation,
} from './financeiroAccessService.js';

import { requireOperationalSubscription } from './assinaturaService.js';
import { requireFiadoCapacity } from './fiadoService.js';

import {
  chargeSelect, serializeCharge,
} from './cobrancaService.js';

import { receivePayment } from './pagamentoService.js';
import { parsePaymentCreate } from '../validators/pagamentoValidator.js';
import { moneyToCents, centsToMoney } from '../validators/caixaValidator.js';
import { isValidId } from '../validators/commonValidator.js';
import { civilDate } from '../utils/agenda.js';
import { fail } from './agendaAvailability.js';

function object(value, fields) {
  if (!value || typeof value !== 'object' ||
      Array.isArray(value) ||
      Object.keys(value).some(k => !fields.includes(k))) {
    fail(400, 'Dados inválidos');
  }
}

function parseBilling(id, input) {
  object(input, ['expectedVersion', 'clientId', 'fiado', 'payment']);

  if (!Number.isSafeInteger(input.expectedVersion) ||
      input.expectedVersion < 1 ||
      input.expectedVersion >= 2147483647) {
    fail(400, 'Versão inválida');
  }

  if (input.clientId != null && !isValidId(input.clientId)) {
    fail(400, 'Cliente inválido');
  }

  if (input.fiado !== undefined && typeof input.fiado !== 'boolean') {
    fail(400, 'Opção de fiado inválida');
  }

  let payment = null;

  if (input.payment != null) {
    object(input.payment, [
      'method', 'amount', 'tenderedAmount', 'changeAmount',
    ]);

    try {
      payment = parsePaymentCreate({
        ...input.payment,
        sessionId: id,
        tenderedAmount: input.payment.tenderedAmount ?? input.payment.amount,
        changeAmount: input.payment.changeAmount ?? '0.00',
        operationKey: 'reservation_payment_' + id,
        allocations: [{ chargeId: id, amount: input.payment.amount }],
      });
    } catch (error) {
      fail(400, error.message);
    }
  }

  return {
    expectedVersion: input.expectedVersion,
    clientId: input.clientId ?? null,
    fiado: input.fiado === true,
    payment,
  };
}

export async function reservationOrigin(tx, actor, id) {
  return tx.chargeOrigin.findFirst({
    where: {
      arenaId: actor.arenaId,
      reservationId: id,
      kind: 'RESERVATION',
    },
    include: {
      charges: { select: chargeSelect },
    },
  });
}

export async function billReservation(db, actor, id, input) {
  if (!isValidId(id)) fail(404, 'Reserva não encontrada');

  const data = parseBilling(id, input);

  const hash = createHash('sha256')
    .update(JSON.stringify({ ...data, actorId: actor.userId }))
    .digest('hex');

  return withFinancialTransaction(
    db, actor, ['reservations.manage'],
    async (tx, context) => {
      const required = [
        'reservations.read', 'courts.read',
        'charges.read', 'charges.create',
        ...(data.payment ? ['payments.receive'] : []),
      ];

      if (required.some(p => !context.permissions.includes(p))) {
        fail(403, 'Acesso negado');
      }

      await requireOperationalSubscription(tx, actor.arenaId);

      const arenaId = actor.arenaId;
      const where = { arenaId_id: { arenaId, id } };

      const row = await tx.courtReservation.findUnique({
        where, include: { court: true },
      });

      if (!row) fail(404, 'Reserva não encontrada');
      if (row.canceledAt) fail(409, 'Reserva cancelada');

      const previous = await reservationOrigin(tx, actor, id);

      if (previous) {
        if (previous.reservationBillingHash !== hash) {
          fail(409, 'Reserva já possui cobrança');
        }

        return {
          reservationId: id,
          version: row.version,
          charge: serializeCharge(previous.charges[0]),
        };
      }

      if (row.version !== data.expectedVersion) {
        fail(409, 'Reserva alterada. Atualize os dados');
      }

      if (row.clientId && data.clientId && row.clientId !== data.clientId) {
        fail(409, 'Cliente diferente do cliente da reserva');
      }

      const clientId = row.clientId ?? data.clientId;

      if (!clientId) fail(400, 'Selecione um cliente cadastrado');

      const client = await tx.client.findUnique({
        where: { arenaId_id: { arenaId, id: clientId } },
      });

      if (!client) fail(404, 'Cliente não encontrado');
      if (!client.active) fail(409, 'Cliente inativo');

      const total = moneyToCents(row.amount.toFixed(2));

      if (total === 0n) fail(409, 'Reserva gratuita não exige cobrança');

      const paid = data.payment ? moneyToCents(data.payment.amount) : 0n;

      if (paid > total) fail(400, 'Valor superior ao total da reserva');

      const remaining = total - paid;

      if (remaining > 0n) {
        if (!data.fiado) fail(400, 'Confirme o saldo em aberto');

        try {
          await requireFiadoCapacity(tx, {
            arenaId, clientId, amount: centsToMoney(remaining),
          });
        } catch (error) {
          if (['Cliente não encontrado', 'Cliente inativo',
            'Limite de fiado excedido'].includes(error.message)) {
            fail(409, error.message);
          }
          throw error;
        }
      }

      let session = null;

      if (data.payment) {
        session = await tx.cashSession.findFirst({
          where: {
            arenaId,
            operatorId: actor.userId,
            closedAt: null,
          },
        });

        if (!session) fail(409, 'Abra um caixa antes de receber');
      }

      const updated = await tx.courtReservation.update({
        where,
        data: {
          clientId,
          version: { increment: 1 },
        },
      });

      const origin = await tx.chargeOrigin.create({
        data: {
          arenaId,
          kind: 'RESERVATION',
          reservationId: id,
          reservationBillingHash: hash,
          operationKey: 'reservation_' + id,
          createdById: actor.userId,
        },
      });

      const charge = await tx.charge.create({
        data: {
          arenaId,
          originId: origin.id,
          originKind: 'RESERVATION',
          clientId,
          debtorKey: clientId,
          installment: 1,
          category: 'COURT_RENTAL',
          description: 'Reserva - ' + row.court.name + ' - ' + civilDate(row.date),
          amount: row.amount.toFixed(2),
          competenceDate: row.date,
          dueDate: row.date,
        },
      });

      await auditFinancialOperation(
        tx, actor, 'CREATE', 'Charge', charge.id
      );

      await auditFinancialOperation(
        tx, actor, 'UPDATE', 'CourtReservation', id
      );

      if (data.payment) {
        await receivePayment(
          { $transaction: fn => fn(tx) },
          actor,
          {
            ...data.payment,
            sessionId: session.id,
            payerClientId: clientId,
            allocations: [{
              chargeId: charge.id,
              amount: data.payment.amount,
            }],
          }
        );
      }

      const saved = await tx.charge.findUnique({
        where: { arenaId_id: { arenaId, id: charge.id } },
        select: chargeSelect,
      });

      return {
        reservationId: id,
        version: updated.version,
        charge: serializeCharge(saved),
      };
    }
  );
}

export async function requireUnbilledReservation(tx, actor, id) {
  if (await reservationOrigin(tx, actor, id)) {
    fail(409, 'Reserva com cobrança. Cancele e crie outra reserva');
  }
}

export async function cancelReservationCharge(
  tx, actor, id, context, reason
) {
  const origin = await reservationOrigin(tx, actor, id);

  if (!origin) return;

  if (!context.permissions.includes('charges.cancel')) {
    fail(403, 'Sem permissão para cancelar a cobrança');
  }

  const charge = origin.charges[0];

  if (!charge || charge.status !== 'ACTIVE') {
    fail(409, 'Cobrança da reserva inválida');
  }

  if (moneyToCents(serializeCharge(charge).paidAmount) !== 0n) {
    fail(409, 'Estorne os recebimentos antes de cancelar a reserva');
  }

  const cancelReason = reason || 'Cancelamento da reserva';

  await tx.charge.update({
    where: {
      arenaId_id: {
        arenaId: actor.arenaId,
        id: charge.id,
      },
    },
    data: {
      status: 'CANCELED',
      canceledAt: new Date(),
      canceledById: actor.userId,
      cancelReason,
      cancelKey: 'reservation_cancel_' + id,
      version: { increment: 1 },
    },
  });

  await auditFinancialOperation(
    tx, actor, 'CANCEL', 'Charge', charge.id, cancelReason
  );
}
