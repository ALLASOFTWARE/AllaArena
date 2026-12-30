import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isManualRetryCandidate,
  safeRetryErrorCodes,
} from '../src/utils/whatsappRetry.js';

const message = {
  status: 'FAILED',
  attemptCount: 3,
  providerMessageId: null,
  acceptedAt: null,
  lastErrorCode: 'PREPARATION_FAILED',
};

test('WhatsApp: reenvio somente de falhas anteriores ao envio', () => {
  for (const code of safeRetryErrorCodes) {
    assert.equal(
      isManualRetryCandidate({
        ...message,
        lastErrorCode: code,
      }),
      true
    );
  }
});

test('WhatsApp: bloqueia resultados desconhecidos', () => {
  assert.equal(
    isManualRetryCandidate({
      ...message,
      status: 'UNKNOWN',
    }),
    false
  );
});

test('WhatsApp: bloqueia mensagens aceitas pelo provedor', () => {
  assert.equal(
    isManualRetryCandidate({
      ...message,
      providerMessageId: 'wamid.exemplo',
      acceptedAt: new Date(),
    }),
    false
  );
});

test('WhatsApp: bloqueia falhas externas não conciliadas', () => {
  assert.equal(
    isManualRetryCandidate({
      ...message,
      lastErrorCode: 'PROVIDER_REPORTED_FAILURE',
    }),
    false
  );
});

test('WhatsApp: preserva limite total de tentativas', () => {
  assert.equal(
    isManualRetryCandidate({
      ...message,
      attemptCount: 4,
    }),
    false
  );
});

test('WhatsApp: não permite reenfileirar mensagem pendente', () => {
  for (const status of [
    'PENDING',
    'PROCESSING',
    'RETRY_WAIT',
    'ACCEPTED',
    'DELIVERED',
    'READ',
    'CANCELED',
  ]) {
    assert.equal(
      isManualRetryCandidate({ ...message, status }),
      false
    );
  }
});
