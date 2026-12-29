import test from 'node:test';
import assert from 'node:assert/strict';

import {
  startWhatsAppJob,
  runWhatsAppCycle,
} from '../src/services/whatsappJob.js';

test('Worker WhatsApp: desabilitado por padrão', () => {
  assert.equal(
    startWhatsAppJob(null, { env: {} }),
    null
  );
});

test('Worker WhatsApp: exige homologação', () => {
  assert.equal(
    startWhatsAppJob(null, {
      env: {
        NODE_ENV: 'development',
        WHATSAPP_DELIVERY_ENABLED: 'true',
      },
    }),
    null
  );
});

test('Worker WhatsApp: nunca inicia transporte real em testes', () => {
  assert.equal(
    startWhatsAppJob(null, {
      env: {
        NODE_ENV: 'test',
        WHATSAPP_DELIVERY_ENABLED: 'true',
        EVOLUTION_DELIVERY_HOMOLOGATED: 'true',
      },
    }),
    null
  );
});

test('Worker WhatsApp: exige transporte configurado', async () => {
  await assert.rejects(
    runWhatsAppCycle(null),
    /Transporte WhatsApp não configurado/
  );
});
