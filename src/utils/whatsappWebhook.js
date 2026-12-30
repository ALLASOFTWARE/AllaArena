import {
  createHmac,
  createHash,
  timingSafeEqual,
} from 'node:crypto';

import {
  isValidId,
} from '../validators/commonValidator.js';

export function deriveWhatsAppWebhookToken(
  arenaId, env = process.env
) {
  if (!isValidId(arenaId)) {
    throw new Error('Arena inválida');
  }

  const raw = env.WHATSAPP_WEBHOOK_SECRET;

  if (
    typeof raw !== 'string' ||
    !/^[A-Za-z0-9+/]{43}=$/.test(raw)
  ) {
    throw new Error('Segredo de webhook inválido');
  }

  const key = Buffer.from(raw, 'base64');

  if (
    key.length !== 32 ||
    key.toString('base64') !== raw
  ) {
    throw new Error('Segredo de webhook inválido');
  }

  return createHmac('sha256', key)
    .update(
      'alla-whatsapp-webhook:v1:' +
      arenaId.toLowerCase()
    )
    .digest('hex');
}

export function verifyWhatsAppWebhookToken(
  arenaId, token, env = process.env
) {
  if (
    typeof token !== 'string' ||
    !/^[a-f0-9]{64}$/.test(token)
  ) {
    return false;
  }

  try {
    const expected = deriveWhatsAppWebhookToken(
      arenaId, env
    );

    return timingSafeEqual(
      Buffer.from(token, 'hex'),
      Buffer.from(expected, 'hex')
    );
  } catch {
    return false;
  }
}

export function whatsappPhoneHash(phone) {
  if (
    typeof phone !== 'string' ||
    !/^\+55\d{10,11}$/.test(phone)
  ) {
    throw new Error('Telefone inválido');
  }

  return createHash('sha256')
    .update(phone)
    .digest('hex');
}

const statuses = new Map([
  ['DELIVERED', 'DELIVERED'],
  ['DELIVERY_ACK', 'DELIVERED'],
  ['READ', 'READ'],
  ['FAILED', 'FAILED'],
  ['ERROR', 'FAILED'],
]);

export function parseEvolutionReceipt(
  arenaId, payload
) {
  if (
    !isValidId(arenaId) ||
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    throw new Error('Evento inválido');
  }

  if (
    payload.instance !==
      'alla-' + arenaId.toLowerCase()
  ) {
    throw new Error('Instância inválida');
  }

  if (payload.event !== 'messages.update') {
    return null;
  }

  const data = payload.data;

  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data)
  ) {
    throw new Error('Evento inválido');
  }

  if (data.fromMe === false) return null;

  if (data.fromMe !== true) {
    throw new Error('Origem inválida');
  }

  const status = statuses.get(data.status);

  if (!status) return null;

  if (
    typeof data.keyId !== 'string' ||
    !/^wamid\.[!-~]{1,240}$/.test(data.keyId) ||
    typeof data.remoteJid !== 'string' ||
    !/^55\d{10,11}@s\.whatsapp\.net$/.test(
      data.remoteJid
    )
  ) {
    throw new Error('Identificação inválida');
  }

  const phone = '+' + data.remoteJid.split('@')[0];

  return {
    providerMessageId: data.keyId,
    recipientPhoneHash: whatsappPhoneHash(phone),
    status,
  };
}
