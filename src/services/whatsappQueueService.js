import {
  withWhatsAppReceiptLock,
  reconcileWhatsAppReceipts,
} from './whatsappReceiptService.js';

import { randomUUID } from 'node:crypto';

import {
  isValidId,
} from '../validators/commonValidator.js';

import {
  canReceiveWhatsApp,
  canReceiveWhatsAppBirthday,
  normalizeWhatsAppPhone,
} from '../validators/whatsappValidator.js';

import {
  parseTemplateKind,
} from '../validators/whatsappTemplateValidator.js';

import {
  canOperateSubscription,
} from './assinaturaService.js';

const timezone = 'America/Sao_Paulo';
const leaseDuration = 60000;

function validDate(value) {
  return value instanceof Date &&
    Number.isFinite(value.getTime());
}

function localTime(date) {
  if (!validDate(date)) {
    throw new Error('Data inválida');
  }

  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date).map(p => [p.type, p.value])
  );

  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export function withinWhatsAppWindow(connection, date) {
  const { minute } = localTime(date);

  return minute >= connection.windowStartMinute &&
    minute < connection.windowEndMinute;
}

function connectionEnabled(connection) {
  return Boolean(
    connection?.active &&
    connection.automationEnabled &&
    connection.status === 'CONNECTED'
  );
}

function skip(reason) {
  return { queued: false, reason };
}

// Uso interno. O chamador deve validar a origem real
// da mensagem. Não expor diretamente ao navegador.

export async function enqueueWhatsAppMessage(tx, event) {
  const {
    arenaId,
    clientId,
    sourceId,
    kind,
    occurrenceDate,
    scheduledAt,
  } = event;

  parseTemplateKind(kind);

  if (
    ![arenaId, clientId, sourceId].every(isValidId) ||
    !validDate(occurrenceDate) ||
    !validDate(scheduledAt) ||
    occurrenceDate.toISOString().slice(11) !== '00:00:00.000Z' ||
    occurrenceDate.toISOString().slice(0, 10) !==
      localTime(scheduledAt).date
  ) {
    throw new Error('Evento de mensagem inválido');
  }

  const arena = await tx.arena.findUnique({
    where: { id: arenaId },
    select: { active: true },
  });

  if (!arena?.active) return skip('ARENA_INACTIVE');

  const subscription = await tx.subscription.findFirst({
    where: { arenaId, endedAt: null },
    include: { version: true },
  });

  if (!canOperateSubscription(subscription)) {
    return skip('SUBSCRIPTION_INACTIVE');
  }

  const connection = await tx.whatsAppConnection.findUnique({
    where: { arenaId },
  });

  if (!connectionEnabled(connection)) {
    return skip('CONNECTION_DISABLED');
  }

  if (!withinWhatsAppWindow(connection, scheduledAt)) {
    return skip('OUTSIDE_WINDOW');
  }

  const template = await tx.whatsAppTemplate.findUnique({
    where: {
      arenaId_kind: { arenaId, kind },
    },
  });

  if (!template?.enabled) {
    return skip('TEMPLATE_DISABLED');
  }

  const client = await tx.client.findUnique({
    where: {
      arenaId_id: { arenaId, id: clientId },
    },
    include: { whatsAppPreference: true },
  });

  if (
    !client ||
    !canReceiveWhatsApp(client, client.whatsAppPreference)
  ) {
    return skip('CONSENT_REQUIRED');
  }

  if (
    kind === 'BIRTHDAY' &&
    !canReceiveWhatsAppBirthday(
      client, client.whatsAppPreference
    )
  ) {
    return skip('BIRTHDAY_CONSENT_REQUIRED');
  }

  const result = await tx.whatsAppMessage.createMany({
    data: [{
      arenaId,
      connectionId: connection.id,
      clientId,
      templateId: template.id,
      kind,
      sourceId,
      occurrenceDate,
      recipientPhone: normalizeWhatsAppPhone(client.phone),
      templateName: template.providerName,
      templateVersion: template.version,
      language: template.language,
      scheduledAt,
      nextAttemptAt: scheduledAt,
    }],

    skipDuplicates: true,
  });

  return result.count === 1
    ? { queued: true, reason: null }
    : skip('DUPLICATE');
}

// Reserva atomicamente uma mensagem para processamento.
// Nenhuma comunicação externa acontece aqui.

export async function claimWhatsAppMessage(
  db, arenaId, now = new Date()
) {
  if (!isValidId(arenaId) || !validDate(now)) {
    throw new Error('Consulta inválida');
  }

  const connection = await db.whatsAppConnection.findUnique({
    where: { arenaId },
  });

  if (
    !connectionEnabled(connection) ||
    !withinWhatsAppWindow(connection, now)
  ) {
    return null;
  }

  const token = randomUUID();

  const expiresAt = new Date(
    now.getTime() + leaseDuration
  );

  const rows = await db.$queryRaw`
    WITH candidate AS (
      SELECT m."id"
      FROM "WhatsAppMessage" m

      JOIN "WhatsAppConnection" c
        ON c."arenaId" = m."arenaId"
        AND c."id" = m."connectionId"

      JOIN "Arena" a
        ON a."id" = m."arenaId"

      WHERE m."arenaId" = ${arenaId}::uuid
        AND a."active"
        AND c."active"
        AND c."automationEnabled"
        AND c."status" = 'CONNECTED'
        AND m."status" IN ('PENDING', 'RETRY_WAIT')
        AND m."nextAttemptAt" <= ${now}

      ORDER BY m."nextAttemptAt", m."id"

      LIMIT 1
      FOR UPDATE OF m SKIP LOCKED
    )
    UPDATE "WhatsAppMessage" m

    SET
      "status" = 'PROCESSING',
      "nextAttemptAt" = NULL,
      "attemptCount" = m."attemptCount" + 1,
      "leaseToken" = ${token}::uuid,
      "leaseExpiresAt" = ${expiresAt},
      "updatedAt" = ${now}

    FROM candidate

    WHERE m."id" = candidate."id"

    RETURNING
      m."id",
      m."arenaId",
      m."leaseToken",
      m."leaseExpiresAt",
      m."attemptCount"
  `;

  return rows[0] ?? null;
}

// Finalização condicionada à posse da reserva.
// O status ACCEPTED não significa entrega ao cliente.

export async function finishWhatsAppClaim(
  db, claim, outcome, now = new Date()
) {
  if (
    ![claim?.id, claim?.arenaId, claim?.leaseToken].every(isValidId) ||
    !validDate(now) ||
    !['ACCEPTED', 'FAILED', 'UNKNOWN', 'CANCELED']
      .includes(outcome?.status)
  ) {
    throw new Error('Finalização inválida');
  }

  const accepted = outcome.status === 'ACCEPTED';

  if (accepted) {
    if (
      typeof outcome.providerMessageId !== 'string' ||
      !/^[!-~]{1,255}$/.test(outcome.providerMessageId)
    ) {
      throw new Error('Identificador externo inválido');
    }
  } else {
    if (
      typeof outcome.errorCode !== 'string' ||
      !/^[A-Z0-9_]{1,64}$/.test(outcome.errorCode)
    ) {
      throw new Error('Código de resultado inválido');
    }
  }

  const persist = async tx => {
    const result = await tx.whatsAppMessage.updateMany({
    where: {
      id: claim.id,
      arenaId: claim.arenaId,
      status: 'PROCESSING',
      leaseToken: claim.leaseToken,
      leaseExpiresAt: { gt: now },
    },

    data: {
      status: outcome.status,
      leaseToken: null,
      leaseExpiresAt: null,
      nextAttemptAt: null,

      ...(accepted
        ? {
            providerMessageId: outcome.providerMessageId,
            acceptedAt: now,
            lastErrorCode: null,
          }
        : {
            lastErrorCode: outcome.errorCode,
          }),
    },
  });

    if (accepted && result.count === 1) {
      await reconcileWhatsAppReceipts(
        tx, claim.arenaId, claim.id, now
      );
    }

    return result.count === 1;
  };

  if (!accepted) return persist(db);

  return Boolean(await withWhatsAppReceiptLock(
    db, claim.arenaId, persist
  ));
}

// Uma reserva expirada pode representar envio realizado
// sem confirmação. Não reenviar automaticamente.

export async function recoverExpiredWhatsAppClaims(
  db, arenaId, now = new Date()
) {
  if (!isValidId(arenaId) || !validDate(now)) {
    throw new Error('Consulta inválida');
  }

  const result = await db.whatsAppMessage.updateMany({
    where: {
      arenaId,
      status: 'PROCESSING',
      leaseExpiresAt: { lte: now },
    },

    data: {
      status: 'UNKNOWN',
      lastErrorCode: 'LEASE_EXPIRED',
      leaseToken: null,
      leaseExpiresAt: null,
      nextAttemptAt: null,
    },
  });

  return result.count;
}

// Reagenda exclusivamente falhas anteriores ao envio.

export async function retryWhatsAppClaim(
  db, claim, errorCode, now = new Date()
) {
  const retryable = [
    'PREPARATION_FAILED',
    'TEMPLATE_VERIFICATION_FAILED',
    'LEASE_INSUFFICIENT',
  ];

  if (
    !retryable.includes(errorCode) ||
    ![claim?.id, claim?.arenaId, claim?.leaseToken]
      .every(isValidId) ||
    !validDate(now)
  ) {
    return false;
  }

  const message = await db.whatsAppMessage.findFirst({
    where: {
      id: claim.id,
      arenaId: claim.arenaId,
      status: 'PROCESSING',
      leaseToken: claim.leaseToken,
      leaseExpiresAt: { gt: now },
    },

    include: { connection: true },
  });

  if (
    !message ||
    message.attemptCount >= 3 ||
    !connectionEnabled(message.connection)
  ) {
    return false;
  }

  const delay = message.attemptCount === 1
    ? 60000
    : 300000;

  const next = new Date(now.getTime() + delay);

  if (
    !withinWhatsAppWindow(message.connection, next) ||
    localTime(next).date !==
      message.occurrenceDate.toISOString().slice(0, 10)
  ) {
    return false;
  }

  const result = await db.whatsAppMessage.updateMany({
    where: {
      id: claim.id,
      arenaId: claim.arenaId,
      status: 'PROCESSING',
      leaseToken: claim.leaseToken,
      leaseExpiresAt: { gt: now },
    },

    data: {
      status: 'RETRY_WAIT',
      nextAttemptAt: next,
      lastErrorCode: errorCode,
      leaseToken: null,
      leaseExpiresAt: null,
    },
  });

  return result.count === 1;
}
