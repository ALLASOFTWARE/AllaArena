import {
  isValidId,
} from '../validators/commonValidator.js';

import {
  moneyToCents,
} from '../validators/caixaValidator.js';

import {
  todayBrazil,
} from '../utils/mensalidade.js';

import {
  monthlyReminderTargets,
  brazilScheduledAt,
} from '../utils/whatsappMonthly.js';

import {
  canOperateSubscription,
} from './assinaturaService.js';

import {
  chargeSelect,
  serializeCharge,
} from './cobrancaService.js';

import {
  enqueueWhatsAppMessage,
} from './whatsappQueueService.js';

const dayKey = date => date.toISOString().slice(0, 10);

function isMonthly(charge) {
  return (
    charge.originKind === 'MEMBERSHIP' &&
    charge.category === 'MEMBERSHIP'
  ) || (
    charge.originKind === 'LESSON_ENROLLMENT' &&
    charge.category === 'TUITION'
  );
}

export async function generateMonthlyWhatsAppReminders(
  db, arenaId, now = new Date()
) {
  if (!isValidId(arenaId)) {
    throw new Error('Arena inválida');
  }

  const today = todayBrazil(now);

  const result = {
    processed: 0,
    queued: 0,
    skipped: 0,
  };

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

      const connection = await tx.whatsAppConnection.findUnique({
        where: { arenaId },
      });

      if (
        !connection?.active ||
        !connection.automationEnabled ||
        connection.status !== 'CONNECTED'
      ) {
        return null;
      }

      const subscription = await tx.subscription.findFirst({
        where: { arenaId, endedAt: null },
        include: { version: true },
      });

      if (!canOperateSubscription(subscription)) {
        return null;
      }

      if (
        connection.windowEndMinute < 1440 &&
        now >= brazilScheduledAt(
          today,
          connection.windowEndMinute
        )
      ) {
        return null;
      }

      const targets = monthlyReminderTargets(
        today, connection
      );

      const byDate = new Map(
        targets.map(t => [
          dayKey(t.dueDate),
          t.kind,
        ])
      );

      const scheduledAt = brazilScheduledAt(
        today,
        connection.defaultSendMinute
      );

      const rows = await tx.$queryRaw`
        SELECT
          c."id",
          c."clientId",
          to_char(c."dueDate", 'YYYY-MM-DD') AS "dueDate"

        FROM "Charge" c

        LEFT JOIN LATERAL (
          SELECT SUM(pa."netAmount") AS paid
          FROM "PaymentAllocationBalance" pa
          WHERE pa."arenaId" = c."arenaId"
            AND pa."chargeId" = c."id"
        ) a ON true

        WHERE c."arenaId" = ${arenaId}::uuid
          AND c."status" = 'ACTIVE'
          AND c."clientId" IS NOT NULL

          AND (
            (
              c."originKind" = 'MEMBERSHIP'
              AND c."category" = 'MEMBERSHIP'
            )
            OR (
              c."originKind" = 'LESSON_ENROLLMENT'
              AND c."category" = 'TUITION'
            )
          )

          AND c."dueDate" IN (
            ${dayKey(targets[0].dueDate)}::date,
            ${dayKey(targets[1].dueDate)}::date,
            ${dayKey(targets[2].dueDate)}::date
          )

          AND COALESCE(a.paid, 0) < c."amount"

          AND (
            ${cursor}::uuid IS NULL
            OR c."id" > ${cursor}::uuid
          )

        ORDER BY c."id"
        LIMIT 50
      `;

      let queued = 0;

      for (const row of rows) {
        const notification = await enqueueWhatsAppMessage(
          tx,
          {
            arenaId,
            clientId: row.clientId,
            sourceId: row.id,
            kind: byDate.get(row.dueDate),
            occurrenceDate: today,
            scheduledAt,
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

  return result;
}

// Consulta novamente o saldo antes de preparar o envio.
// Mensalidades quitadas ou canceladas deixam de ser elegíveis.

export async function getMonthlyReminderSource(
  db, message, today = todayBrazil()
) {
  if (
    !message?.occurrenceDate ||
    dayKey(message.occurrenceDate) !== dayKey(today)
  ) {
    return null;
  }

  const connection = await db.whatsAppConnection.findUnique({
    where: { arenaId: message.arenaId },
  });

  if (
    !connection ||
    connection.id !== message.connectionId
  ) {
    return null;
  }

  const target = monthlyReminderTargets(
    today, connection
  ).find(t => t.kind === message.kind);

  if (!target) return null;

  const charge = await db.charge.findUnique({
    where: {
      arenaId_id: {
        arenaId: message.arenaId,
        id: message.sourceId,
      },
    },
    select: chargeSelect,
  });

  if (
    !charge ||
    !isMonthly(charge) ||
    charge.status !== 'ACTIVE' ||
    charge.clientId !== message.clientId ||
    !charge.dueDate ||
    dayKey(charge.dueDate) !== dayKey(target.dueDate)
  ) {
    return null;
  }

  const financial = serializeCharge(charge, today);

  if (moneyToCents(financial.outstandingAmount) <= 0n) {
    return null;
  }

  return {
    chargeId: charge.id,
    clientId: charge.clientId,
    dueDate: charge.dueDate,
    amountDue: financial.outstandingAmount,
  };
}
