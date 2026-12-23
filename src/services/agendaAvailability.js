import { overlaps, civilDate } from '../utils/agenda.js';
import { todayBrazil } from '../utils/mensalidade.js';

export class AgendaError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function fail(status, message) {
  throw new AgendaError(status, message);
}

function occurrenceKey(groupId, courtId, date, slot) {
  return [
    groupId, courtId, civilDate(date),
    slot.startMinute, slot.endMinute,
  ].join(':');
}

export function groupEvents(groups, releases, dates) {
  const released = new Set(releases.filter(r => r.released)
    .map(r => occurrenceKey(r.groupId, r.courtId, r.date, r)));

  const events = [];

  for (const date of dates) {
    for (const group of groups) {
      for (const slot of group.schedules) {
        if (slot.weekDay !== date.getUTCDay()) continue;

        const id = occurrenceKey(group.id, group.courtId, date, slot);

        events.push({
          id,
          kind: 'ASSOCIATION',
          groupId: group.id,
          courtId: group.courtId,
          name: group.name,
          date: civilDate(date),
          startMinute: slot.startMinute,
          endMinute: slot.endMinute,
          released: released.has(id),
        });
      }
    }
  }

  return events;
}

export async function requireActiveCourt(tx, arenaId, courtId) {
  const court = await tx.court.findUnique({
    where: { arenaId_id: { arenaId, id: courtId } },
  });

  if (!court) fail(404, 'Quadra não encontrada');
  if (!court.active) fail(409, 'Quadra inativa');

  return court;
}

export async function assertSlotsAvailable(
  tx, arenaId, courtId, slots, excludeId = null
) {
  const dates = slots.map(s => s.date);

  const bookings = await tx.courtReservation.findMany({
    where: {
      arenaId, courtId,
      date: { in: dates },
      canceledAt: null,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  });

  const groups = await tx.associationGroup.findMany({
    where: { arenaId, courtId, active: true },
    include: { schedules: true },
  });

  const releases = await tx.courtGroupRelease.findMany({
    where: {
      arenaId, courtId,
      date: { in: dates },
      released: true,
    },
  });

  const fixed = groupEvents(groups, releases, dates);

  for (const slot of slots) {
    const date = civilDate(slot.date);

    if (bookings.some(b =>
      civilDate(b.date) === date && overlaps(b, slot)
    )) {
      fail(409, 'Já existe uma reserva nesse horário: ' + date);
    }

    if (fixed.some(b =>
      !b.released && b.date === date && overlaps(b, slot)
    )) {
      fail(409, 'Horário ocupado por associação: ' + date);
    }
  }
}

export async function assertGroupCourtAvailable(
  tx, arenaId, groupId, courtId, schedules
) {
  await requireActiveCourt(tx, arenaId, courtId);

  const groups = await tx.associationGroup.findMany({
    where: {
      arenaId, courtId, active: true,
      id: { not: groupId },
    },
    include: { schedules: true },
  });

  for (const group of groups) {
    if (group.schedules.some(existing => schedules.some(slot =>
      existing.weekDay === slot.weekDay && overlaps(existing, slot)
    ))) {
      fail(409, 'Conflito com outro grupo de associação');
    }
  }

  const today = todayBrazil();

  const bookings = await tx.courtReservation.findMany({
    where: { arenaId, courtId, canceledAt: null, date: { gte: today } },
  });

  const releases = await tx.courtGroupRelease.findMany({
    where: { arenaId, courtId, groupId, released: true, date: { gte: today } },
  });

  const keys = new Set(releases.map(r =>
    occurrenceKey(groupId, courtId, r.date, r)));

  for (const booking of bookings) {
    for (const slot of schedules) {
      if (
        booking.date.getUTCDay() === slot.weekDay &&
        overlaps(booking, slot) &&
        !keys.has(occurrenceKey(groupId, courtId, booking.date, slot))
      ) {
        fail(409, 'Conflito com reserva em ' + civilDate(booking.date));
      }
    }
  }
}
