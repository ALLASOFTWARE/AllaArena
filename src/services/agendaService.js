import { findLinkedOrder } from './reservaComandaService.js';

import {
  requireUnbilledReservation,
  cancelReservationCharge,
} from './reservaFinanceiroService.js';

import {
  chargeSelect,
  serializeCharge,
} from './cobrancaService.js';

export { billReservation } from './reservaFinanceiroService.js';

import { createHash } from 'node:crypto';
import * as v from '../validators/agendaValidator.js';

import {
  loadFinancialActor, withFinancialTransaction,
  auditFinancialOperation,
} from './financeiroAccessService.js';

import { requireOperationalSubscription } from './assinaturaService.js';
import { todayBrazil } from '../utils/mensalidade.js';
import { isValidId } from '../validators/commonValidator.js';

import {
  addDays, civilDate, weeklyDates, reservationAmount,
} from '../utils/agenda.js';

import {
  AgendaError, fail, groupEvents, requireActiveCourt,
  assertSlotsAvailable, assertGroupCourtAvailable,
  loadLessonEvents,
} from './agendaAvailability.js';

export { AgendaError };

function parse(parser, input) {
  try { return parser(input); }
  catch (error) { fail(400, error.message); }
}

function scoped(actor, id) {
  if (!isValidId(id)) fail(404, 'Registro não encontrado');
  return { arenaId_id: { arenaId: actor.arenaId, id } };
}

function serialize(row) {
  const { chargeOrigin, salesOrders, ...fields } = row;

  return {
    ...fields,
    ...(chargeOrigin !== undefined
      ? { billing: chargeOrigin
          ? serializeCharge(chargeOrigin.charges[0])
          : null }
      : {}),
    ...(salesOrders !== undefined
      ? { salesOrder: salesOrders[0] ?? null }
      : {}),
    ...(salesOrders !== undefined
      ? { salesOrder: salesOrders[0] ?? null }
      : {}),
    kind: 'RESERVATION',
    date: civilDate(row.date),
    hourlyRate: row.hourlyRate.toFixed(2),
    amount: row.amount.toFixed(2),
    status: row.canceledAt ? 'CANCELED' : 'ACTIVE',
  };
}

function requireFuture(date) {
  if (date < todayBrazil()) fail(409, 'Data anterior ao dia atual');
}

async function write(db, actor, callback) {
  return withFinancialTransaction(
    db, actor, ['reservations.manage'],
    async (tx, context) => {
      if (!context.permissions.includes('reservations.read') ||
          !context.permissions.includes('courts.read')) {
        fail(403, 'Acesso negado');
      }

      await requireOperationalSubscription(tx, actor.arenaId);

      return callback(tx, context);
    }
  );
}

async function currentReservation(tx, actor, id, version) {
  const row = await tx.courtReservation.findUnique({
    where: scoped(actor, id),
  });

  if (!row) fail(404, 'Reserva não encontrada');
  if (row.canceledAt) fail(409, 'Reserva cancelada');
  if (row.version !== version) fail(409, 'Reserva alterada. Atualize os dados');

  return row;
}

export async function listAgenda(db, actor, input = {}) {
  const q = parse(v.parseAgendaQuery, input);

  return db.$transaction(async tx => {
    const context = await loadFinancialActor(
      tx, actor, ['reservations.read']
    );

    if (!context.permissions.includes('courts.read')) {
      fail(403, 'Acesso negado');
    }

    const arenaId = actor.arenaId;

    const courts = await tx.court.findMany({
      where: {
        arenaId,
        ...(q.courtId ? { id: q.courtId } : { active: true }),
      },
      orderBy: { name: 'asc' },
    });

    if (q.courtId && !courts.length) {
      fail(404, 'Quadra não encontrada');
    }

    const filter = {
      arenaId,
      courtId: { in: courts.map(c => c.id) },
    };

    const range = { gte: q.from, lte: q.to };

    const bookings = await tx.courtReservation.findMany({
      where: { ...filter, date: range },
      include: {
        ...(context.permissions.includes('charges.read') ? {
          chargeOrigin: {
            include: {
              charges: { select: chargeSelect },
            },
          },
        } : {}),
        ...(context.permissions.includes('sales.read') ? {
          salesOrders: {
            where: {
              status: { in: ['OPEN','CLOSED'] },
              correction: { is: null },
            },
            select: {
              id: true,
              number: true,
              status: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        } : {}),
      },
    });

    const groups = await tx.associationGroup.findMany({
      where: { ...filter, active: true },
      include: { schedules: true },
    });

    const releases = await tx.courtGroupRelease.findMany({
      where: { ...filter, date: range, released: true },
    });

    const dates = [];
    const today = todayBrazil();

    for (let date = q.from; date <= q.to; date = addDays(date, 1)) {
      if (date >= today) dates.push(date);
    }

    const lessons = await loadLessonEvents(
      tx,
      arenaId,
      courts.map(c => c.id),
      dates
    );

    const events = [
      ...bookings.map(serialize),
      ...groupEvents(groups, releases, dates),
      ...lessons,
    ].sort((a, b) =>
      a.date.localeCompare(b.date) ||
      a.startMinute - b.startMinute
    );

    return {
      from: civilDate(q.from),
      to: civilDate(q.to),
      courts: courts.map(c => ({
        ...c, hourlyRate: c.hourlyRate.toFixed(2),
      })),
      events,
    };
  }, { isolationLevel: 'RepeatableRead' });
}

export async function createReservation(db, actor, input) {
  const data = parse(v.parseReservation, input);

  const requestHash = createHash('sha256')
    .update(JSON.stringify(data)).digest('hex');

  return write(db, actor, async tx => {
    const arenaId = actor.arenaId;

    const existing = await tx.courtReservation.findMany({
      where: { arenaId, operationKey: data.operationKey },
      orderBy: { batchIndex: 'asc' },
    });

    if (existing.length) {
      if (existing.length !== data.weeks ||
          existing.some(row => row.requestHash !== requestHash)) {
        fail(409, 'Chave de operação já utilizada');
      }
      return existing.map(serialize);
    }

    const dates = weeklyDates(data.date, data.weeks);
    requireFuture(dates[0]);

    const court = await requireActiveCourt(tx, arenaId, data.courtId);

    let name = data.name;

    if (data.clientId) {
      const client = await tx.client.findUnique({
        where: scoped(actor, data.clientId),
      });

      if (!client) fail(404, 'Cliente não encontrado');
      if (!client.active) fail(409, 'Cliente inativo');

      name = client.name;
    }

    const slots = dates.map(date => ({
      date,
      startMinute: data.startMinute,
      endMinute: data.endMinute,
    }));

    await assertSlotsAvailable(tx, arenaId, court.id, slots);

    const hourlyRate = court.hourlyRate.toFixed(2);
    const amount = reservationAmount(
      hourlyRate, data.startMinute, data.endMinute
    );

    const rows = [];

    for (let index = 0; index < slots.length; index++) {
      const row = await tx.courtReservation.create({
        data: {
          ...slots[index],
          arenaId, courtId: court.id,
          clientId: data.clientId,
          name, note: data.note,
          hourlyRate, amount,
          operationKey: data.operationKey,
          batchIndex: index,
          requestHash,
          createdById: actor.userId,
        },
      });

      await auditFinancialOperation(
        tx, actor, 'CREATE', 'CourtReservation', row.id
      );

      rows.push(serialize(row));
    }

    return rows;
  });
}

export async function moveReservation(db, actor, id, input) {
  const { expectedVersion, ...data } = parse(v.parseMove, input);

  return write(db, actor, async tx => {
    await currentReservation(tx, actor, id, expectedVersion);

    if (await findLinkedOrder(tx, actor, id))
      fail(409, 'Encerre ou corrija a comanda antes de reagendar');

    await requireUnbilledReservation(tx, actor, id);

    requireFuture(data.date);

    const court = await requireActiveCourt(
      tx, actor.arenaId, data.courtId
    );

    await assertSlotsAvailable(
      tx, actor.arenaId, court.id, [data], id
    );

    const hourlyRate = court.hourlyRate.toFixed(2);

    const row = await tx.courtReservation.update({
      where: scoped(actor, id),
      data: {
        ...data,
        hourlyRate,
        amount: reservationAmount(
          hourlyRate, data.startMinute, data.endMinute
        ),
        version: { increment: 1 },
      },
    });

    await auditFinancialOperation(
      tx, actor, 'UPDATE', 'CourtReservation', id
    );

    return serialize(row);
  });
}

export async function cancelReservation(db, actor, id, input) {
  const data = parse(v.parseCancel, input);

  return write(db, actor, async (tx, context) => {
    await currentReservation(tx, actor, id, data.expectedVersion);

    if (await findLinkedOrder(tx, actor, id))
      fail(409, 'Cancele ou corrija a comanda vinculada primeiro');


    const row = await tx.courtReservation.update({
      where: scoped(actor, id),
      data: {
        canceledAt: new Date(),
        canceledById: actor.userId,
        version: { increment: 1 },
      },
    });

    await cancelReservationCharge(
      tx, actor, id, context, data.reason
    );

    await auditFinancialOperation(
      tx, actor, 'CANCEL', 'CourtReservation', id, data.reason
    );

    return serialize(row);
  });
}

function requireAssociationManagement(context) {
  if (!context.permissions.includes('associations.read') ||
      !context.permissions.includes('associations.manage')) {
    fail(403, 'Acesso negado');
  }
}

export async function linkGroup(db, actor, id, input) {
  const data = parse(v.parseGroupLink, input);

  return write(db, actor, async (tx, context) => {
    requireAssociationManagement(context);

    const where = scoped(actor, id);

    const group = await tx.associationGroup.findUnique({
      where, include: { schedules: true },
    });

    if (!group) fail(404, 'Grupo não encontrado');

    if (group.updatedAt.toISOString() !== data.expectedUpdatedAt) {
      fail(409, 'Grupo alterado. Atualize os dados');
    }

    if (data.courtId) {
      if (!group.active) fail(409, 'Grupo inativo');

      await assertGroupCourtAvailable(
        tx, actor.arenaId, id, data.courtId, group.schedules
      );
    }

    const row = await tx.associationGroup.update({
      where,
      data: { courtId: data.courtId },
      include: { schedules: true },
    });

    await auditFinancialOperation(
      tx, actor, 'UPDATE', 'AssociationGroup', id
    );

    return row;
  });
}

export async function releaseOccurrence(db, actor, id, input) {
  const data = parse(v.parseRelease, input);

  return write(db, actor, async (tx, context) => {
    requireAssociationManagement(context);
    requireFuture(data.date);

    const arenaId = actor.arenaId;

    const group = await tx.associationGroup.findUnique({
      where: scoped(actor, id),
      include: { schedules: true },
    });

    if (!group?.active || !group.courtId) {
      fail(404, 'Grupo ativo com quadra não encontrado');
    }

    await requireActiveCourt(tx, arenaId, group.courtId);

    if (!group.schedules.some(s =>
      s.weekDay === data.date.getUTCDay() &&
      s.startMinute === data.startMinute &&
      s.endMinute === data.endMinute
    )) {
      fail(404, 'Horário do grupo não encontrado');
    }

    if (!data.released) {
      const booking = await tx.courtReservation.findFirst({
        where: {
          arenaId,
          courtId: group.courtId,
          date: data.date,
          canceledAt: null,
          startMinute: { lt: data.endMinute },
          endMinute: { gt: data.startMinute },
        },
      });

      if (booking) fail(409, 'Horário ocupado por outra reserva');
    }

    const key = {
      arenaId, groupId: id, courtId: group.courtId,
      date: data.date,
      startMinute: data.startMinute,
      endMinute: data.endMinute,
    };

    const previous = await tx.courtGroupRelease.findFirst({ where: key });

    if (previous?.released === data.released) return previous;

    const row = previous
      ? await tx.courtGroupRelease.update({
          where: scoped(actor, previous.id),
          data: {
            released: data.released,
            updatedById: actor.userId,
          },
        })
      : await tx.courtGroupRelease.create({
          data: {
            ...key,
            released: data.released,
            updatedById: actor.userId,
          },
        });

    await auditFinancialOperation(
      tx, actor, previous ? 'UPDATE' : 'CREATE',
      'CourtGroupRelease', row.id
    );

    return row;
  });
}
