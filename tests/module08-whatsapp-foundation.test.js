import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

import {
  encryptApiKey,
  decryptApiKey,
} from '../src/utils/whatsappCrypto.js';

import {
  allowedEvolutionUrl,
  parseWhatsAppSettings,
  normalizeWhatsAppPhone,
  parseWhatsAppPreference,
  canReceiveWhatsApp,
} from '../src/validators/whatsappValidator.js';

const secret = randomBytes(32).toString('base64');

const binding = {
  arenaId: 'arena-a',
  instanceName: 'alla-arena-a',
  baseUrl: 'https://evolution.example.invalid',
};

test('WhatsApp: credencial criptografada e recuperada', () => {
  const token = 'chave-sintetica-exclusiva';

  const first = encryptApiKey(token, secret, binding);
  const second = encryptApiKey(token, secret, binding);

  assert.notEqual(first, token);
  assert.notEqual(first, second);

  assert.equal(
    decryptApiKey(first, secret, binding),
    token
  );
});

test('WhatsApp: credencial não pode ser transferida entre arenas', () => {
  const encrypted = encryptApiKey(
    'chave-sintetica', secret, binding
  );

  assert.throws(() =>
    decryptApiKey(encrypted, secret, {
      ...binding,
      arenaId: 'arena-b',
    })
  );

  assert.throws(() =>
    decryptApiKey(encrypted, secret, {
      ...binding,
      baseUrl: 'https://outro.example.invalid',
    })
  );
});

test('WhatsApp: recusa chave de criptografia inválida', () => {
  assert.throws(() =>
    encryptApiKey('token', 'invalida', binding)
  );
});

test('WhatsApp: URL limitada a servidores autorizados', () => {
  const env = {
    NODE_ENV: 'test',
    EVOLUTION_ALLOWED_BASE_URLS:
      'https://evolution.example.invalid',
  };

  assert.equal(
    allowedEvolutionUrl(
      'https://evolution.example.invalid/', env
    ),
    'https://evolution.example.invalid'
  );

  assert.throws(() =>
    allowedEvolutionUrl('https://externo.invalid', env)
  );

  assert.throws(() =>
    allowedEvolutionUrl(
      'http://169.254.169.254', env
    )
  );
});

const settings = {
  expectedVersion: 0,
  baseUrl: 'https://evolution.example.invalid',
  apiKey: 'token-sintetico',
  windowStartMinute: 480,
  windowEndMinute: 1080,
  defaultSendMinute: 540,
};

test('WhatsApp: configuração valida horários', () => {
  assert.equal(
    parseWhatsAppSettings(settings).defaultSendMinute,
    540
  );

  assert.throws(() =>
    parseWhatsAppSettings({
      ...settings,
      defaultSendMinute: 1200,
    })
  );
});

test('WhatsApp: navegador não determina arena ou estado da conexão', () => {
  for (const field of [
    'arenaId',
    'instanceName',
    'status',
    'automationEnabled',
    'active',
    'apiKeyCiphertext',
  ]) {
    assert.throws(() =>
      parseWhatsAppSettings({
        ...settings,
        [field]: 'indevido',
      })
    );
  }
});

test('WhatsApp: normalização de telefone brasileiro', () => {
  assert.equal(
    normalizeWhatsAppPhone('(83) 99999-1234'),
    '+5583999991234'
  );

  assert.equal(
    normalizeWhatsAppPhone('+55 83 99999-1234'),
    '+5583999991234'
  );

  assert.equal(normalizeWhatsAppPhone('123'), null);
});

test('WhatsApp: consentimento exige telefone e origem', () => {
  const input = {
    expectedVersion: 0,
    action: 'GRANT',
    consentPhone: '+5583999991234',
    consentSource: 'Autorização registrada',
  };

  assert.equal(
    parseWhatsAppPreference(input).action,
    'GRANT'
  );

  assert.throws(() =>
    parseWhatsAppPreference({
      ...input,
      consentSource: '',
    })
  );
});

test('WhatsApp: sem consentimento ou com cliente inativo não envia', () => {
  const client = {
    phone: '83999991234',
    active: true,
  };

  const pref = {
    enabled: true,
    consentStatus: 'GRANTED',
    consentPhone: '+5583999991234',
  };

  assert.equal(canReceiveWhatsApp(client, pref), true);
  assert.equal(canReceiveWhatsApp(client, null), false);

  assert.equal(
    canReceiveWhatsApp(client, {
      ...pref,
      consentStatus: 'REVOKED',
    }),
    false
  );

  assert.equal(
    canReceiveWhatsApp(client, {
      ...pref,
      enabled: false,
    }),
    false
  );

  assert.equal(
    canReceiveWhatsApp({
      ...client,
      active: false,
    }, pref),
    false
  );
});

test('WhatsApp: alteração do telefone impede envio ao número novo', () => {
  assert.equal(
    canReceiveWhatsApp({
      phone: '83988881234',
      active: true,
    }, {
      enabled: true,
      consentStatus: 'GRANTED',
      consentPhone: '+5583999991234',
    }),
    false
  );
});
