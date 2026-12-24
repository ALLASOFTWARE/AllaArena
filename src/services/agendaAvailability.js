import { overlaps, civilDate, addDays } from '../utils/agenda.js';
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


// Horários recorrentes de aulas.

export function lessonOccursOn(schedule, date) {
  return (
    !schedule.canceledBeforeStart &&
    date.getUTCDay() === schedule.weekDay &&
    date >= schedule.startsOn &&
    (!schedule.endsOn || date <= schedule.endsOn)
  );
}

export function weeklySlotsOverlap(a, b, from) {
  if (
    a.canceledBeforeStart ||
    b.canceledBeforeStart ||
    a.weekDay !== b.weekDay ||
    !overlaps(a, b)
  ) return false;

  const start = [from, a.startsOn, b.startsOn]
    .filter(Boolean)
    .reduce((max, date) => date > max ? date : max);

  const ends = [a.endsOn, b.endsOn].filter(Boolean);

  const end = ends.length
    ? ends.reduce((min, date) => date < min ? date : min)
    : null;

  const offset =
    (a.weekDay - start.getUTCDay() + 7) % 7;

  const first = addDays(start, offset);

  return !end || first <= end;
}

export function lessonEvents(schedules, dates) {
  const events = [];

  for (const schedule of schedules) {
    const released = new Set(
      (schedule.releases ?? [])
        .filter(r => r.released)
        .map(r => civilDate(r.date))
    );

    for (const date of dates) {
      if (!lessonOccursOn(schedule, date)) continue;

      const day = civilDate(date);

      events.push({
        id: schedule.id + ':' + day,
        kind: 'LESSON',
        scheduleId: schedule.id,
        lessonClassId: schedule.lessonClassId,
        courtId: schedule.courtId,
        name: schedule.lessonClass?.name ?? 'Aula',
        date: day,
        startMinute: schedule.startMinute,
        endMinute: schedule.endMinute,
        released: released.has(day),
      });
    }
  }

  return events;
}

export async function loadLessonEvents(
  tx, arenaId, courtIds, dates, excludeId = null
) {
  if (!courtIds.length || !dates.length) return [];

  const from = dates.reduce((a, b) => a < b ? a : b);
  const to = dates.reduce((a, b) => a > b ? a : b);

  const schedules = await tx.lessonSchedule.findMany({
    where: {
      arenaId,
      courtId: { in: courtIds },
      canceledBeforeStart: false,
      lessonClass: { active: true },
      startsOn: { lte: to },

      OR: [
        { endsOn: null },
        { endsOn: { gte: from } },
      ],

      ...(excludeId ? {
        id: { not: excludeId },
      } : {}),
    },

    include: {
      lessonClass: {
        select: { name: true },
      },
      releases: {
        where: {
          date: { in: dates },
          released: true,
        },
        select: {
          date: true,
          released: true,
        },
      },
    },
  });

  return lessonEvents(schedules, dates);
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
  tx, arenaId, courtId, slots,
  excludeId = null, excludeLessonScheduleId = null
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

  const lessons = await loadLessonEvents(
    tx, arenaId, [courtId], dates, excludeLessonScheduleId
  );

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

    if (lessons.some(event =>
      !event.released &&
      event.date === date &&
      overlaps(event, slot)
    )) {
      fail(409, 'Horário ocupado por aula: ' + date);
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

  const lessonSchedules = await tx.lessonSchedule.findMany({
    where: {
      arenaId,
      courtId,
      canceledBeforeStart: false,
      lessonClass: { active: true },
      OR: [
        { endsOn: null },
        { endsOn: { gte: today } },
      ],
    },
  });

  if (lessonSchedules.some(existing =>
    schedules.some(slot =>
      weeklySlotsOverlap(existing, slot, today)
    )
  )) {
    fail(409, 'Conflito com horário recorrente de aula');
  }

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


// O chamador deve manter o bloqueio transacional da arena.

export async function assertLessonScheduleAvailable(
  tx, arenaId, slot, teacherId, excludeId = null
) {
  await requireActiveCourt(tx, arenaId, slot.courtId);

  const today = todayBrazil();

  const from = slot.startsOn > today
    ? slot.startsOn
    : today;

  if (slot.endsOn && slot.endsOn < from) return;

  const others = await tx.lessonSchedule.findMany({
    where: {
      arenaId,
      canceledBeforeStart: false,
      lessonClass: { active: true },

      ...(excludeId ? {
        id: { not: excludeId },
      } : {}),

      ...(slot.endsOn ? {
        startsOn: { lte: slot.endsOn },
      } : {}),

      AND: [
        {
          OR: [
            { endsOn: null },
            { endsOn: { gte: from } },
          ],
        },
        {
          OR: [
            { courtId: slot.courtId },
            { lessonClassId: slot.lessonClassId },

            ...(teacherId ? [{
              lessonClass: { teacherId },
            }] : []),
          ],
        },
      ],
    },
  });

  for (const existing of others) {
    if (!weeklySlotsOverlap(existing, slot, from)) {
      continue;
    }

    if (existing.lessonClassId === slot.lessonClassId) {
      fail(409, 'Turma possui horários sobrepostos');
    }

    if (existing.courtId === slot.courtId) {
      fail(409, 'Quadra ocupada por outra turma');
    }

    fail(409, 'Professor possui outra turma nesse horário');
  }

  const groups = await tx.associationGroup.findMany({
    where: {
      arenaId,
      courtId: slot.courtId,
      active: true,
    },
    include: { schedules: true },
  });

  if (groups.some(group =>
    group.schedules.some(existing =>
      weeklySlotsOverlap(existing, slot, from)
    )
  )) {
    fail(409, 'Conflito com horário de associação');
  }

  const bookings = await tx.courtReservation.findMany({
    where: {
      arenaId,
      courtId: slot.courtId,
      canceledAt: null,
      startMinute: { lt: slot.endMinute },
      endMinute: { gt: slot.startMinute },

      date: {
        gte: from,
        ...(slot.endsOn ? { lte: slot.endsOn } : {}),
      },
    },
  });

  // Uma ocorrência já liberada não impede a manutenção
  // do horário recorrente existente.

  const releases = excludeId
    ? await tx.lessonOccurrenceRelease.findMany({
        where: {
          arenaId,
          scheduleId: excludeId,
          released: true,
          date: { gte: from },
        },
        select: { date: true },
      })
    : [];

  const released = new Set(
    releases.map(row => civilDate(row.date))
  );

  for (const booking of bookings) {
    if (
      lessonOccursOn(slot, booking.date) &&
      !released.has(civilDate(booking.date))
    ) {
      fail(
        409,
        'Conflito com reserva em ' + civilDate(booking.date)
      );
    }
  }
}
