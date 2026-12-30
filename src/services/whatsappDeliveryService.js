import {
  safeRetryErrorCodes,
} from '../utils/whatsappRetry.js';

import {
  canReceiveWhatsApp,
  canReceiveWhatsAppBirthday,
  normalizeWhatsAppPhone,
} from '../validators/whatsappValidator.js';

import {
  buildWhatsAppParameters,
} from '../utils/whatsappMessageParameters.js';

import {
  todayBrazil,
} from '../utils/mensalidade.js';

import {
  canOperateSubscription,
} from './assinaturaService.js';

import {
  getMonthlyReminderSource,
} from './whatsappMonthlyService.js';

import {
  getNotificationSource,
} from './whatsappNotificationsService.js';

import {
  getBirthdaySource,
} from './whatsappBirthdayService.js';

import {
  claimWhatsAppMessage,
  finishWhatsAppClaim,
  retryWhatsAppClaim,
  withinWhatsAppWindow,
} from './whatsappQueueService.js';

const dayKey = date => date.toISOString().slice(0, 10);

function reject(errorCode) {
  return { ready: false, errorCode };
}

export async function prepareWhatsAppClaim(
  db, claim, now = new Date()
) {
  const message = await db.whatsAppMessage.findFirst({
    where: {
      id: claim.id,
      arenaId: claim.arenaId,
      status: 'PROCESSING',
      leaseToken: claim.leaseToken,
      leaseExpiresAt: { gt: now },
    },

    include: {
      arena: {
        select: {
          name: true,
          active: true,
        },
      },
      connection: true,
      template: true,
      client: {
        include: {
          whatsAppPreference: true,
        },
      },
    },
  });

  if (!message) {
    return reject('LEASE_LOST');
  }

  const {
    arena,
    connection,
    template,
    client,
  } = message;

  if (
    !arena.active ||
    !connection.active ||
    !connection.automationEnabled ||
    connection.status !== 'CONNECTED' ||
    !connection.automationStartedAt ||
    message.createdAt < connection.automationStartedAt
  ) {
    return reject('CONNECTION_DISABLED');
  }

  if (
    !withinWhatsAppWindow(connection, now) ||
    message.scheduledAt > now ||
    dayKey(message.occurrenceDate) !==
      dayKey(todayBrazil(now))
  ) {
    return reject('MESSAGE_EXPIRED');
  }

  const subscription = await db.subscription.findFirst({
    where: {
      arenaId: claim.arenaId,
      endedAt: null,
    },
    include: { version: true },
  });

  if (!canOperateSubscription(subscription)) {
    return reject('SUBSCRIPTION_INACTIVE');
  }

  if (
    !template.enabled ||
    template.version !== message.templateVersion ||
    template.providerName !== message.templateName ||
    template.language !== message.language
  ) {
    return reject('TEMPLATE_CHANGED');
  }

  const preference = client.whatsAppPreference;

  if (
    !canReceiveWhatsApp(client, preference) ||
    normalizeWhatsAppPhone(client.phone) !==
      message.recipientPhone
  ) {
    return reject('CONSENT_REQUIRED');
  }

  if (
    message.kind === 'BIRTHDAY' &&
    !canReceiveWhatsAppBirthday(client, preference)
  ) {
    return reject('BIRTHDAY_CONSENT_REQUIRED');
  }

  let source;

  if (message.kind.startsWith('MONTHLY_')) {
    source = await getMonthlyReminderSource(
      db, message, todayBrazil(now)
    );
  } else if (message.kind === 'BIRTHDAY') {
    source = await getBirthdaySource(
      db, message, now
    );
  } else {
    source = await getNotificationSource(
      db, message, now
    );
  }

  if (!source) {
    return reject('SOURCE_INELIGIBLE');
  }

  let parameters;

  try {
    parameters = buildWhatsAppParameters(
      template,
      {
        clientName: client.name,
        arenaName: arena.name,
        source,
      }
    );
  } catch {
    return reject('INVALID_PARAMETERS');
  }

  // Resultado exclusivamente interno.
  // A conexão contém a credencial criptografada.

  return {
    ready: true,
    connection,
    template,
    preferenceVersion: preference.version,
    recipientPhone: message.recipientPhone,
    parameters,
  };
}

function normalizeOutcome(outcome) {
  if (
    outcome?.status === 'ACCEPTED' &&
    typeof outcome.providerMessageId === 'string' &&
    /^[!-~]{1,255}$/.test(outcome.providerMessageId)
  ) {
    return {
      status: 'ACCEPTED',
      providerMessageId: outcome.providerMessageId,
    };
  }

  if (
    ['FAILED', 'UNKNOWN'].includes(outcome?.status) &&
    typeof outcome.errorCode === 'string' &&
    /^[A-Z0-9_]{1,64}$/.test(outcome.errorCode)
  ) {
    return {
      status: outcome.status,
      errorCode: safeRetryErrorCodes.includes(outcome.errorCode)
        ? 'PROVIDER_RESULT_NOT_RETRYABLE'
        : outcome.errorCode,
    };
  }

  return {
    status: 'UNKNOWN',
    errorCode: 'INVALID_PROVIDER_RESPONSE',
  };
}

// Processa somente uma mensagem por chamada.
// Não há transporte externo padrão.

export async function processNextWhatsAppMessage(
  db,
  arenaId,
  {
    transport,
    clock = () => new Date(),
  } = {}
) {
  if (
    typeof transport?.verifyTemplate !== 'function' ||
    typeof transport?.sendTemplate !== 'function'
  ) {
    throw new Error('Transporte WhatsApp não configurado');
  }

  const claim = await claimWhatsAppMessage(
    db, arenaId, clock()
  );

  if (!claim) {
    return { processed: false };
  }

  async function finish(outcome) {
    const persisted = await finishWhatsAppClaim(
      db, claim, outcome, clock()
    );

    return {
      processed: true,
      status: outcome.status,
      persisted,
    };
  }

  async function retryOrFinish(errorCode) {
    const scheduled = await retryWhatsAppClaim(
      db, claim, errorCode, clock()
    );

    if (scheduled) {
      return {
        processed: true,
        status: 'RETRY_WAIT',
        persisted: true,
      };
    }

    return finish({
      status: 'FAILED',
      errorCode,
    });
  }

  let prepared;

  try {
    prepared = await prepareWhatsAppClaim(
      db, claim, clock()
    );
  } catch {
    return retryOrFinish('PREPARATION_FAILED');
  }

  if (!prepared.ready) {
    return finish({
      status: 'CANCELED',
      errorCode: prepared.errorCode,
    });
  }

  // Verificação remota do modelo antes do envio.

  let approved;

  try {
    approved = await transport.verifyTemplate(
      prepared.connection,
      prepared.template
    );
  } catch {
    return retryOrFinish('TEMPLATE_VERIFICATION_FAILED');
  }

  if (approved !== true) {
    return finish({
      status: 'FAILED',
      errorCode: 'TEMPLATE_NOT_APPROVED',
    });
  }

  // Revalida depois da operação externa de verificação.
  // Não mantém transação financeira aberta durante a rede.

  let current;

  try {
    current = await prepareWhatsAppClaim(
      db, claim, clock()
    );
  } catch {
    return retryOrFinish('PREPARATION_FAILED');
  }

  if (!current.ready) {
    return finish({
      status: 'CANCELED',
      errorCode: current.errorCode,
    });
  }

  if (
    current.connection.version !==
      prepared.connection.version ||
    current.template.version !==
      prepared.template.version ||
    current.preferenceVersion !==
      prepared.preferenceVersion
  ) {
    return finish({
      status: 'CANCELED',
      errorCode: 'CONFIGURATION_CHANGED',
    });
  }

  // Reserva de tempo para o envio e a finalização.

  if (
    claim.leaseExpiresAt.getTime() -
      clock().getTime() < 15000
  ) {
    return retryOrFinish('LEASE_INSUFFICIENT');
  }

  let outcome;

  try {
    outcome = normalizeOutcome(
      await transport.sendTemplate(
        current.connection,
        {
          phone: current.recipientPhone,
          name: current.template.providerName,
          language: current.template.language,
          parameters: current.parameters,
        }
      )
    );
  } catch {
    // O provedor pode ter recebido a mensagem.
    // Não presumir falha definitiva e não reenviar.

    outcome = {
      status: 'UNKNOWN',
      errorCode: 'DELIVERY_RESULT_UNKNOWN',
    };
  }

  return finish(outcome);
}
