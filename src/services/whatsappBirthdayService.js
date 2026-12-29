import { isValidId } from '../validators/commonValidator.js';

import {
  canReceiveWhatsAppBirthday,
} from '../validators/whatsappValidator.js';

import { todayBrazil } from '../utils/mensalidade.js';

import { brazilScheduledAt } from '../utils/whatsappMonthly.js';

import {
  canOperateSubscription,
} from './assinaturaService.js';

import {
  enqueueWhatsAppMessage,
  withinWhatsAppWindow,
} from './whatsappQueueService.js';

const dayKey = date => date.toISOString().slice(0, 10);

export function isBirthday(birthDate, today) {
  if (!birthDate || !today) return false;

  return birthDate <= today &&
    birthDate.getUTCMonth() === today.getUTCMonth() &&
    birthDate.getUTCDate() === today.getUTCDate();
}

async function birthdayConfiguration(db, arenaId, now) {
  const connection = await db.whatsAppConnection.findUnique({
    where: { arenaId },
  });

  if (
    !connection?.active ||
    !connection.automationEnabled ||
    connection.status !== 'CONNECTED' ||
    !connection.automationStartedAt ||
    connection.automationStartedAt > now
  ) {
    return null;
  }

  const template = await db.whatsAppTemplate.findUnique({
    where: {
      arenaId_kind: {
        arenaId,
        kind: 'BIRTHDAY',
      },
    },
  });

  // Modelo desabilitado significa aniversários desativados.
  if (!template?.enabled) return null;

  const subscription = await db.subscription.findFirst({
    where: {
      arenaId,
      endedAt: null,
    },
    include: { version: true },
  });

  if (!canOperateSubscription(subscription)) return null;

  const today = todayBrazil(now);

  if (
    connection.windowEndMinute < 1440 &&
    now >= brazilScheduledAt(
      today,
      connection.windowEndMinute
    )
  ) {
    return null;
  }

  return {
    connection,
    template,
    today,
    scheduledAt: brazilScheduledAt(
      today,
      connection.defaultSendMinute
    ),
  };
}

export async function generateWhatsAppBirthdays(
  db, arenaId, now = new Date()
) {
  if (!isValidId(arenaId)) {
    throw new Error('Arena inválida');
  }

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

      const config = await birthdayConfiguration(
        tx, arenaId, now
      );

      if (!config) return null;

      const rows = await tx.$queryRaw`
        SELECT c."id"

        FROM "Client" c

        JOIN "WhatsAppPreference" p
          ON p."arenaId" = c."arenaId"
          AND p."clientId" = c."id"

        WHERE c."arenaId" = ${arenaId}::uuid
          AND c."active"
          AND c."birthDate" IS NOT NULL
          AND c."birthDate" <= ${dayKey(config.today)}::date

          AND EXTRACT(MONTH FROM c."birthDate") =
            EXTRACT(MONTH FROM ${dayKey(config.today)}::date)

          AND EXTRACT(DAY FROM c."birthDate") =
            EXTRACT(DAY FROM ${dayKey(config.today)}::date)

          AND p."enabled"
          AND p."consentStatus" = 'GRANTED'
          AND p."birthdayConsentStatus" = 'GRANTED'

          AND (
            ${cursor}::uuid IS NULL
            OR c."id" > ${cursor}::uuid
          )

        ORDER BY c."id"
        LIMIT 50
      `;

      let queued = 0;

      for (const row of rows) {
        const outcome = await enqueueWhatsAppMessage(
          tx, {
            arenaId,
            clientId: row.id,
            sourceId: row.id,
            kind: 'BIRTHDAY',
            occurrenceDate: config.today,
            scheduledAt: config.scheduledAt,
          }
        );

        if (outcome.queued) queued++;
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

export async function getBirthdaySource(
  db, message, now = new Date()
) {
  if (
    !message ||
    message.kind !== 'BIRTHDAY' ||
    message.clientId !== message.sourceId ||
    !message.occurrenceDate ||
    dayKey(message.occurrenceDate) !==
      dayKey(todayBrazil(now))
  ) {
    return null;
  }

  const config = await birthdayConfiguration(
    db, message.arenaId, now
  );

  if (
    !config ||
    !withinWhatsAppWindow(config.connection, now) ||
    config.connection.id !== message.connectionId ||
    config.template.id !== message.templateId ||
    config.template.version !== message.templateVersion
  ) {
    return null;
  }

  const client = await db.client.findUnique({
    where: {
      arenaId_id: {
        arenaId: message.arenaId,
        id: message.clientId,
      },
    },
    include: {
      whatsAppPreference: true,
    },
  });

  if (
    !client ||
    !canReceiveWhatsAppBirthday(
      client,
      client.whatsAppPreference
    ) ||
    !isBirthday(client.birthDate, config.today)
  ) {
    return null;
  }

  return {
    clientId: client.id,
    clientName: client.name,
  };
}
