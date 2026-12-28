import { Prisma } from '@prisma/client';

import { loadFinancialActor } from './financeiroAccessService.js';

import {
  parseDashboardPeriod,
  DashboardQueryError,
} from './dashboardService.js';

import {
  groupEvents,
  loadLessonEvents,
} from './agendaAvailability.js';

import {
  addDays,
  civilDate,
} from '../utils/agenda.js';

import { todayBrazil } from '../utils/mensalidade.js';
import { isValidId } from '../validators/commonValidator.js';

const roles = ['OWNER', 'ADMIN', 'FINANCE'];

const money = value => value?.toFixed(2) ?? '0.00';

function parseQuery(input) {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input)
  ) {
    throw new DashboardQueryError('Consulta inválida.');
  }

  const { courtId, ...query } = input;

  if (courtId !== undefined && !isValidId(courtId)) {
    throw new DashboardQueryError('Quadra inválida.');
  }

  return {
    period: parseDashboardPeriod(query),
    courtId: courtId ?? null,
  };
}

function emptyMinutes() {
  return {
    scheduledMinutes: 0,
    reservationMinutes: 0,
    associationMinutes: 0,
    lessonMinutes: 0,
    overlapMinutes: 0,
  };
}

// União de intervalos: não contabiliza a mesma quadra
// duas vezes no mesmo horário.

export function mergeIntervals(intervals) {
  const sorted = intervals.map(row => ({
    startMinute: row.startMinute,
    endMinute: row.endMinute,
  })).sort((a, b) =>
    a.startMinute - b.startMinute ||
    a.endMinute - b.endMinute
  );

  const merged = [];

  for (const slot of sorted) {
    const previous = merged.at(-1);

    if (
      !previous ||
      slot.startMinute > previous.endMinute
    ) {
      merged.push({ ...slot });
    } else {
      previous.endMinute = Math.max(
        previous.endMinute,
        slot.endMinute
      );
    }
  }

  return merged;
}

function duration(intervals) {
  return intervals.reduce(
    (total, row) =>
      total + row.endMinute - row.startMinute,
    0
  );
}

function sumMinutes(target, source) {
  for (const field of Object.keys(emptyMinutes())) {
    target[field] += source[field];
  }
}

// Calcula utilização agendada por quadra, dia e faixa horária,
// preservando a cobertura parcial dos dados históricos.

function scheduleSummary(courts, dates, events, today) {
  const byCourt = new Map(courts.map(court => [
    court.id,
    {
      courtId: court.id,
      name: court.name,
      active: court.active,
      ...emptyMinutes(),
    },
  ]));

  const daily = new Map(dates.map(date => [
    civilDate(date),
    {
      date: civilDate(date),
      recurringIncluded: date >= today,
      ...emptyMinutes(),
    },
  ]));

  const hourly = Array.from(
    { length: 24 },
    (_, hour) => ({ hour, scheduledMinutes: 0 })
  );

  const weekdays = Array.from(
    { length: 7 },
    (_, weekDay) => ({
      weekDay,
      days: 0,
      scheduledMinutes: 0,
    })
  );

  for (const date of dates) {
    weekdays[date.getUTCDay()].days++;
  }

  const grouped = new Map();

  for (const event of events) {
    const key = `${event.courtId}:${event.date}`;

    if (!grouped.has(key)) {
      grouped.set(key, []);
    }

    grouped.get(key).push(event);
  }

  const totals = emptyMinutes();

  for (const items of grouped.values()) {
    const sample = items[0];

    const occupied = mergeIntervals(items);

    const summary = {
      scheduledMinutes: duration(occupied),

      reservationMinutes: duration(
        mergeIntervals(
          items.filter(row => row.kind === 'RESERVATION')
        )
      ),

      associationMinutes: duration(
        mergeIntervals(
          items.filter(row => row.kind === 'ASSOCIATION')
        )
      ),

      lessonMinutes: duration(
        mergeIntervals(
          items.filter(row => row.kind === 'LESSON')
        )
      ),

      overlapMinutes: duration(items) - duration(occupied),
    };

    sumMinutes(totals, summary);

    sumMinutes(
      byCourt.get(sample.courtId),
      summary
    );

    sumMinutes(
      daily.get(sample.date),
      summary
    );

    const weekday = new Date(
      `${sample.date}T00:00:00Z`
    ).getUTCDay();

    weekdays[weekday].scheduledMinutes +=
      summary.scheduledMinutes;

    for (const slot of occupied) {
      for (let hour = 0; hour < 24; hour++) {
        const minutes = Math.max(
          0,
          Math.min(slot.endMinute, (hour + 1) * 60) -
          Math.max(slot.startMinute, hour * 60)
        );

        hourly[hour].scheduledMinutes += minutes;
      }
    }
  }

  return {
    totals,

    byCourt: [...byCourt.values()],

    daily: [...daily.values()].map(row => ({
      ...row,

      associationMinutes: row.recurringIncluded
        ? row.associationMinutes
        : null,

      lessonMinutes: row.recurringIncluded
        ? row.lessonMinutes
        : null,
    })),

    hourly,

    weekdays,
  };
}

// Cobranças relacionadas às reservas do período.
// O saldo em aberto representa a posição atual.

async function billedRentals(tx, arenaId, courtId, period) {
  return tx.$queryRaw`
    SELECT
      r."courtId",

      COUNT(*)::int AS "chargeCount",

      COALESCE(
        SUM(c."amount"), 0
      ) AS "billedAmount",

      COALESCE(
        SUM(
          GREATEST(
            c."amount" - COALESCE(p.paid, 0),
            0
          )
        ), 0
      ) AS "outstandingAmount"

    FROM "Charge" c

    JOIN "ChargeOrigin" o
      ON o."arenaId" = c."arenaId"
      AND o."id" = c."originId"

    JOIN "CourtReservation" r
      ON r."arenaId" = o."arenaId"
      AND r."id" = o."reservationId"

    LEFT JOIN LATERAL (
      SELECT SUM(a."netAmount") AS paid

      FROM "PaymentAllocationBalance" a

      WHERE a."arenaId" = c."arenaId"
        AND a."chargeId" = c."id"
    ) p ON true

    WHERE c."arenaId" = ${arenaId}::uuid
      AND c."originKind" = 'RESERVATION'
      AND c."status" = 'ACTIVE'

      AND r."date" >= ${period.from}::date
      AND r."date" <= ${period.to}::date

      AND (
        ${courtId}::uuid IS NULL
        OR r."courtId" = ${courtId}::uuid
      )

    GROUP BY r."courtId"
  `;
}

// Recebimentos e estornos de aluguel pela data
// da movimentação financeira, não pela data da reserva.

async function rentalReceipts(tx, arenaId, courtId, bounds) {
  return tx.$queryRaw`
    WITH events AS (
      SELECT
        a."chargeId",
        a."amount" AS gross,
        0::numeric AS reversed

      FROM "Payment" p

      JOIN "PaymentAllocation" a
        ON a."arenaId" = p."arenaId"
        AND a."paymentId" = p."id"

      WHERE p."arenaId" = ${arenaId}::uuid
        AND p."createdAt" >= ${bounds.start}
        AND p."createdAt" < ${bounds.end}

      UNION ALL

      SELECT
        a."chargeId",
        0::numeric,
        a."amount"

      FROM "PaymentReversal" r

      JOIN "PaymentReversalAllocation" a
        ON a."arenaId" = r."arenaId"
        AND a."reversalId" = r."id"
        AND a."paymentId" = r."paymentId"

      WHERE r."arenaId" = ${arenaId}::uuid
        AND r."createdAt" >= ${bounds.start}
        AND r."createdAt" < ${bounds.end}
    )

    SELECT
      b."courtId",

      COALESCE(
        SUM(e.gross), 0
      ) AS "grossAmount",

      COALESCE(
        SUM(e.reversed), 0
      ) AS "reversedAmount",

      COALESCE(
        SUM(e.gross - e.reversed), 0
      ) AS "netAmount"

    FROM events e

    JOIN "Charge" c
      ON c."arenaId" = ${arenaId}::uuid
      AND c."id" = e."chargeId"

    JOIN "ChargeOrigin" o
      ON o."arenaId" = c."arenaId"
      AND o."id" = c."originId"

    JOIN "CourtReservation" b
      ON b."arenaId" = o."arenaId"
      AND b."id" = o."reservationId"

    WHERE c."originKind" = 'RESERVATION'

      AND (
        ${courtId}::uuid IS NULL
        OR b."courtId" = ${courtId}::uuid
      )

    GROUP BY b."courtId"
  `;
}

function sumMoney(rows, field) {
  return rows.reduce(
    (total, row) => total.plus(row[field] ?? 0),
    new Prisma.Decimal(0)
  ).toFixed(2);
}

export async function getCourtReport(db, actor, input = {}) {
  const { courtId, period } = parseQuery(input);

  const today = todayBrazil();

  const from = new Date(`${period.from}T00:00:00Z`);
  const to = new Date(`${period.to}T00:00:00Z`);

  return db.$transaction(async tx => {
    const context = await loadFinancialActor(
      tx, actor, ['reservations.read']
    );

    if (
      !roles.includes(context.user.role.kind) ||
      !context.permissions.includes('courts.read')
    ) {
      throw new Error('Acesso negado');
    }

    const arenaId = actor.arenaId;

    const courts = await tx.court.findMany({
      where: {
        arenaId,
        ...(courtId ? { id: courtId } : {}),
      },

      select: {
        id: true,
        name: true,
        active: true,
      },

      orderBy: { name: 'asc' },
    });

    if (courtId && courts.length === 0) {
      throw new DashboardQueryError(
        'Quadra não encontrada.'
      );
    }

    const dates = [];

    for (
      let date = from;
      date <= to;
      date = addDays(date, 1)
    ) {
      dates.push(date);
    }

    const recurringDates = dates.filter(
      date => date >= today
    );

    const activeCourtIds = courts
      .filter(court => court.active)
      .map(court => court.id);

    const reservations = await tx.courtReservation.findMany({
      where: {
        arenaId,

        courtId: {
          in: courts.map(court => court.id),
        },

        date: { gte: from, lte: to },
      },

      select: {
        courtId: true,
        date: true,
        startMinute: true,
        endMinute: true,
        canceledAt: true,
        amount: true,
      },
    });

    const reservationEvents = reservations
      .filter(row => !row.canceledAt)
      .map(row => ({
        kind: 'RESERVATION',
        courtId: row.courtId,
        date: civilDate(row.date),
        startMinute: row.startMinute,
        endMinute: row.endMinute,
      }));

    let associations = [];
    let lessons = [];

    if (
      recurringDates.length > 0 &&
      activeCourtIds.length > 0
    ) {
      const filter = {
        arenaId,
        courtId: { in: activeCourtIds },
      };

      const groups = await tx.associationGroup.findMany({
        where: {
          ...filter,
          active: true,
        },

        include: {
          schedules: true,
        },
      });

      const releases = await tx.courtGroupRelease.findMany({
        where: {
          ...filter,
          released: true,
          date: {
            gte: recurringDates[0],
            lte: to,
          },
        },
      });

      associations = groupEvents(
        groups,
        releases,
        recurringDates
      ).filter(row => !row.released);

      lessons = (
        await loadLessonEvents(
          tx,
          arenaId,
          activeCourtIds,
          recurringDates
        )
      ).filter(row => !row.released);
    }

    const schedule = scheduleSummary(
      courts,
      dates,
      [
        ...reservationEvents,
        ...associations,
        ...lessons,
      ],
      today
    );

    const bookingTotals = rows => {
      const active = rows.filter(row => !row.canceledAt);

      return {
        activeCount: active.length,

        canceledCount: rows.length - active.length,

        scheduledAmount: sumMoney(active, 'amount'),
      };
    };

    const totalsByCourt = new Map(
      courts.map(court => [court.id, []])
    );

    for (const reservation of reservations) {
      totalsByCourt.get(reservation.courtId).push(reservation);
    }

    const report = {
      period,
      asOf: civilDate(today),
      timezone: 'America/Sao_Paulo',

      coverage: {
        historicalRecurringAvailable: false,

        recurringFrom: recurringDates.length
          ? civilDate(recurringDates[0])
          : null,

        operatingHoursConfigured: false,

        occupancyRate: null,

        actualAttendanceTracked: false,
      },

      schedule: {
        ...schedule,

        byCourt: schedule.byCourt.map(row => ({
          ...row,

          reservations: bookingTotals(
            totalsByCourt.get(row.courtId)
          ),
        })),
      },

      reservations: bookingTotals(reservations),
    };

    // Dados financeiros sujeitos a permissões específicas.

    if (context.permissions.includes('charges.read')) {
      const rows = await billedRentals(
        tx, arenaId, courtId, period
      );

      report.billing = {
        dateBasis: 'RESERVATION_DATE',

        chargeCount: rows.reduce(
          (sum, row) => sum + row.chargeCount,
          0
        ),

        billedAmount: sumMoney(rows, 'billedAmount'),

        outstandingAmount: sumMoney(
          rows, 'outstandingAmount'
        ),

        byCourt: rows.map(row => ({
          courtId: row.courtId,
          chargeCount: row.chargeCount,
          billedAmount: money(row.billedAmount),
          outstandingAmount: money(row.outstandingAmount),
        })),
      };
    }

    if (context.permissions.includes('payments.read')) {
      const [bounds] = await tx.$queryRaw`
        SELECT
          (${period.from}::date::timestamp
            AT TIME ZONE 'America/Sao_Paulo') AS "start",

          ((${period.to}::date + 1)::timestamp
            AT TIME ZONE 'America/Sao_Paulo') AS "end"
      `;

      const rows = await rentalReceipts(
        tx, arenaId, courtId, bounds
      );

      report.receipts = {
        dateBasis: 'PAYMENT_EVENT_DATE',

        grossAmount: sumMoney(rows, 'grossAmount'),

        reversedAmount: sumMoney(rows, 'reversedAmount'),

        netAmount: sumMoney(rows, 'netAmount'),

        byCourt: rows.map(row => ({
          courtId: row.courtId,
          grossAmount: money(row.grossAmount),
          reversedAmount: money(row.reversedAmount),
          netAmount: money(row.netAmount),
        })),
      };
    }

    return report;

  }, {
    isolationLevel: 'RepeatableRead',
    timeout: 30000,
  });
}
