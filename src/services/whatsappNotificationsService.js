import { isValidId } from '../validators/commonValidator.js';

import { todayBrazil } from '../utils/mensalidade.js';

import {
  brazilScheduledAt,
} from '../utils/whatsappMonthly.js';

import {
  notificationKinds,
  addDays,
  notificationSchedule,
} from '../utils/whatsappNotifications.js';

import {
  canOperateSubscription,
} from './assinaturaService.js';

import {
  enqueueWhatsAppMessage,
} from './whatsappQueueService.js';

const dayKey = date => date.toISOString().slice(0, 10);

async function configuration(db, arenaId, kind, now) {
  const connection = await db.whatsAppConnection.findUnique({
    where: { arenaId },
  });

  const schedule = notificationSchedule(
    connection, kind, now
  );

  if (!schedule) return null;

  const template = await db.whatsAppTemplate.findUnique({
    where: {
      arenaId_kind: { arenaId, kind },
    },
  });

  if (!template?.enabled) return null;

  const subscription = await db.subscription.findFirst({
    where: { arenaId, endedAt: null },
    include: { version: true },
  });

  if (!canOperateSubscription(subscription)) return null;

  const cutoff = new Date(Math.max(
    connection.automationStartedAt.getTime(),
    template.updatedAt.getTime(),
    now.getTime() - 86400000
  ));

  return {
    connection,
    template,
    schedule,
    cutoff,
  };
}

async function creditSources(
  db, arenaId, cursor, sourceId
) {
  return db.$queryRaw`
    SELECT
      c."clientId" AS "id",
      c."clientId",
      SUM(
        GREATEST(
          c."amount" - COALESCE(a.paid, 0),
          0
        )
      ) AS "creditBalance"

    FROM "Charge" c

    LEFT JOIN LATERAL (
      SELECT SUM(pa."netAmount") AS paid
      FROM "PaymentAllocationBalance" pa
      WHERE pa."arenaId" = c."arenaId"
        AND pa."chargeId" = c."id"
    ) a ON true

    WHERE c."arenaId" = ${arenaId}::uuid
      AND c."clientId" IS NOT NULL
      AND c."status" = 'ACTIVE'
      AND c."category" NOT IN ('MEMBERSHIP', 'TUITION')

      AND (
        ${cursor}::uuid IS NULL
        OR c."clientId" > ${cursor}::uuid
      )

      AND (
        ${sourceId}::uuid IS NULL
        OR c."clientId" = ${sourceId}::uuid
      )

    GROUP BY c."clientId"

    HAVING SUM(
      GREATEST(
        c."amount" - COALESCE(a.paid, 0),
        0
      )
    ) > 0

    ORDER BY c."clientId"
    LIMIT 50
  `;
}

async function paymentSources(
  db, arenaId, cursor, sourceId, cutoff, now
) {
  return db.$queryRaw`
    SELECT
      p."id",
      p."payerClientId" AS "clientId",
      p."createdAt",
      p."amount" - COALESCE(r.amount, 0)
        AS "paymentAmount"

    FROM "Payment" p

    LEFT JOIN LATERAL (
      SELECT SUM(pr."amount") AS amount
      FROM "PaymentReversal" pr

      WHERE pr."arenaId" = p."arenaId"
        AND pr."paymentId" = p."id"
    ) r ON true

    WHERE p."arenaId" = ${arenaId}::uuid
      AND p."payerClientId" IS NOT NULL
      AND p."createdAt" >= ${cutoff}
      AND p."createdAt" <= ${now}
      AND p."amount" > COALESCE(r.amount, 0)

      AND (
        ${cursor}::uuid IS NULL
        OR p."id" > ${cursor}::uuid
      )

      AND (
        ${sourceId}::uuid IS NULL
        OR p."id" = ${sourceId}::uuid
      )

    ORDER BY p."id"
    LIMIT 50
  `;
}

async function reservationSources(
  db, arenaId, kind, config, now, cursor, sourceId
) {
  const confirmation =
    kind === 'RESERVATION_CONFIRMATION';

  return db.courtReservation.findMany({
    where: {
      arenaId,
      clientId: { not: null },
      canceledAt: null,

      ...(sourceId
        ? { id: sourceId }
        : cursor
          ? { id: { gt: cursor } }
          : {}),

      ...(confirmation
        ? {
            batchIndex: 0,
            createdAt: {
              gte: config.cutoff,
              lte: now,
            },
            date: {
              gte: config.schedule.today,
            },
          }
        : {
            createdAt: { lte: now },
            date: config.schedule.reservationDate,
          }),
    },

    select: {
      id: true,
      clientId: true,
      date: true,
      startMinute: true,
      endMinute: true,
      court: {
        select: { name: true },
      },
    },

    orderBy: { id: 'asc' },
    take: 50,
  });
}

function loadSources(
  db, arenaId, kind, config, now,
  cursor = null, sourceId = null
) {
  if (kind === 'CREDIT_REMINDER') {
    return creditSources(
      db, arenaId, cursor, sourceId
    );
  }

  if (kind === 'PAYMENT_CONFIRMATION') {
    return paymentSources(
      db, arenaId, cursor, sourceId,
      config.cutoff, now
    );
  }

  return reservationSources(
    db, arenaId, kind, config, now,
    cursor, sourceId
  );
}

function sourceData(kind, row, schedule, now) {
  if (kind === 'CREDIT_REMINDER') {
    return {
      clientId: row.clientId,
      creditBalance: row.creditBalance.toFixed(2),
    };
  }

  if (kind === 'PAYMENT_CONFIRMATION') {
    return {
      paymentId: row.id,
      clientId: row.clientId,
      paymentAmount: row.paymentAmount.toFixed(2),
      paymentDate: todayBrazil(row.createdAt),
    };
  }

  const start = brazilScheduledAt(
    row.date, row.startMinute
  );

  // Não notificar uma reserva já iniciada.
  if (
    start <= now ||
    start <= schedule.scheduledAt
  ) {
    return null;
  }

  return {
    reservationId: row.id,
    clientId: row.clientId,
    reservationDate: row.date,
    reservationStartMinute: row.startMinute,
    reservationEndMinute: row.endMinute,
    courtName: row.court.name,
  };
}

export async function generateWhatsAppNotifications(
  db, arenaId, now = new Date()
) {
  if (
    !isValidId(arenaId) ||
    !(now instanceof Date) ||
    !Number.isFinite(now.getTime())
  ) {
    throw new Error('Consulta inválida');
  }

  const result = {
    processed: 0,
    queued: 0,
    skipped: 0,
  };

  for (const kind of notificationKinds) {
    let cursor = null;

    while (true) {
      const page = await db.$transaction(async tx => {
        const [arena] = await tx.$queryRaw`
          SELECT "active"
          FROM "Arena"
          WHERE "id" = ${arenaId}::uuid
          FOR UPDATE
        `;

        if (!arena?.active) return null;

        const config = await configuration(
          tx, arenaId, kind, now
        );

        if (!config) return null;

        const rows = await loadSources(
          tx, arenaId, kind, config, now, cursor
        );

        let queued = 0;

        for (const row of rows) {
          if (!sourceData(
            kind, row, config.schedule, now
          )) {
            continue;
          }

          if (kind === 'CREDIT_REMINDER') {
            const previous = await tx.whatsAppMessage.findFirst({
              where: {
                arenaId,
                kind,
                clientId: row.clientId,
                occurrenceDate: {
                  gte: addDays(config.schedule.today, -6),
                  lte: config.schedule.today,
                },
              },
              select: { id: true },
            });

            if (previous) continue;
          }

          const notification = await enqueueWhatsAppMessage(
            tx, {
              arenaId,
              clientId: row.clientId,
              sourceId: row.id,
              kind,
              occurrenceDate: config.schedule.today,
              scheduledAt: config.schedule.scheduledAt,
            }
          );

          if (notification.queued) queued++;
        }

        return {
          total: rows.length,
          queued,
          cursor: rows.at(-1)?.id ?? null,
        };

      }, {
        isolationLevel: 'ReadCommitted',
        timeout: 30000,
        maxWait: 10000,
      });

      if (!page) break;

      result.processed += page.total;
      result.queued += page.queued;
      result.skipped += page.total - page.queued;

      if (page.total < 50) break;

      cursor = page.cursor;
    }
  }

  return result;
}

// Revalidação imediatamente anterior ao envio.

export async function getNotificationSource(
  db, message, now = new Date()
) {
  if (
    !message ||
    !notificationKinds.includes(message.kind) ||
    !message.occurrenceDate ||
    dayKey(message.occurrenceDate) !==
      dayKey(todayBrazil(now))
  ) {
    return null;
  }

  const config = await configuration(
    db, message.arenaId, message.kind, now
  );

  if (
    !config ||
    config.connection.id !== message.connectionId ||
    config.template.id !== message.templateId ||
    config.template.version !== message.templateVersion
  ) {
    return null;
  }

  const rows = await loadSources(
    db,
    message.arenaId,
    message.kind,
    config,
    now,
    null,
    message.sourceId
  );

  const row = rows[0];

  if (!row || row.clientId !== message.clientId) {
    return null;
  }

  return sourceData(
    message.kind, row, config.schedule, now
  );
}
