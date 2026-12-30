import test from 'node:test';
import assert from 'node:assert/strict';

import {
  deriveWhatsAppWebhookToken,
  verifyWhatsAppWebhookToken,
  whatsappPhoneHash,
  parseEvolutionReceipt,
} from '../src/utils/whatsappWebhook.js';

const arenaId = '10000000-0000-4000-8000-000000000001';
const otherId = '10000000-0000-4000-8000-000000000002';

const env = {
  WHATSAPP_WEBHOOK_SECRET:
    Buffer.alloc(32, 9).toString('base64'),
};

const event = {
  event: 'messages.update',
  instance: 'alla-' + arenaId,
  data: {
    keyId: 'wamid.exemplo',
    remoteJid: '5583999991234@s.whatsapp.net',
    fromMe: true,
    status: 'DELIVERED',
  },
};

test('Webhook: token exclusivo por arena', () => {
  const token = deriveWhatsAppWebhookToken(arenaId, env);

  assert.equal(token.length, 64);

  assert.equal(
    verifyWhatsAppWebhookToken(arenaId, token, env),
    true
  );

  assert.equal(
    verifyWhatsAppWebhookToken(otherId, token, env),
    false
  );
});

test('Webhook: recusa tokens e segredos inválidos', () => {
  assert.equal(
    verifyWhatsAppWebhookToken(arenaId, '', env),
    false
  );

  assert.equal(
    verifyWhatsAppWebhookToken(arenaId, 'a'.repeat(64), {}),
    false
  );
});

test('Webhook: normaliza entrega sem guardar telefone', () => {
  assert.deepEqual(
    parseEvolutionReceipt(arenaId, event),
    {
      providerMessageId: 'wamid.exemplo',
      recipientPhoneHash: whatsappPhoneHash('+5583999991234'),
      status: 'DELIVERED',
    }
  );
});

test('Webhook: normaliza situação do provedor', () => {
  for (const [input, expected] of [
    ['DELIVERY_ACK', 'DELIVERED'],
    ['READ', 'READ'],
    ['FAILED', 'FAILED'],
    ['ERROR', 'FAILED'],
  ]) {
    assert.equal(
      parseEvolutionReceipt(arenaId, {
        ...event,
        data: { ...event.data, status: input },
      }).status,
      expected
    );
  }
});

test('Webhook: recusa instância de outra arena', () => {
  assert.throws(
    () => parseEvolutionReceipt(otherId, event),
    /Instância inválida/
  );
});

test('Webhook: ignora mensagens recebidas e outros estados', () => {
  assert.equal(
    parseEvolutionReceipt(arenaId, {
      ...event,
      data: { ...event.data, fromMe: false },
    }),
    null
  );

  assert.equal(
    parseEvolutionReceipt(arenaId, {
      ...event,
      data: { ...event.data, status: 'SERVER_ACK' },
    }),
    null
  );
});

test('Webhook: recusa identificadores externos inválidos', () => {
  assert.throws(
    () => parseEvolutionReceipt(arenaId, {
      ...event,
      data: { ...event.data, keyId: 'invalido' },
    }),
    /Identificação inválida/
  );
});
