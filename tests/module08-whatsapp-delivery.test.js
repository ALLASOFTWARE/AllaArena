import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildWhatsAppParameters,
} from '../src/utils/whatsappMessageParameters.js';

const data = {
  clientName: 'Cliente Exemplo',
  arenaName: 'Arena Exemplo',
  source: {
    amountDue: '1234.50',
    dueDate: new Date('2026-12-29T00:00:00Z'),
  },
};

test('WhatsApp: parâmetros preservam a ordem do modelo', () => {
  assert.deepEqual(
    buildWhatsAppParameters({
      kind: 'MONTHLY_DUE',
      bodyParameters: [
        'CLIENT_NAME',
        'AMOUNT_DUE',
        'DUE_DATE',
      ],
    }, data),
    [
      'Cliente Exemplo',
      'R$ 1.234,50',
      '29/12/2026',
    ]
  );
});

test('WhatsApp: valores monetários não perdem precisão', () => {
  assert.deepEqual(
    buildWhatsAppParameters({
      kind: 'CREDIT_REMINDER',
      bodyParameters: ['CREDIT_BALANCE'],
    }, {
      ...data,
      source: {
        creditBalance: '9999999999999999.99',
      },
    }),
    ['R$ 9.999.999.999.999.999,99']
  );
});

test('WhatsApp: formata horários de reservas', () => {
  assert.deepEqual(
    buildWhatsAppParameters({
      kind: 'RESERVATION_REMINDER',
      bodyParameters: [
        'RESERVATION_START',
        'RESERVATION_END',
      ],
    }, {
      ...data,
      source: {
        reservationStartMinute: 1080,
        reservationEndMinute: 1200,
      },
    }),
    ['18:00', '20:00']
  );
});

test('WhatsApp: recusa parâmetro incompatível', () => {
  assert.throws(() =>
    buildWhatsAppParameters({
      kind: 'BIRTHDAY',
      bodyParameters: ['AMOUNT_DUE'],
    }, data)
  );
});

test('WhatsApp: recusa parâmetro financeiro ausente', () => {
  assert.throws(() =>
    buildWhatsAppParameters({
      kind: 'MONTHLY_DUE',
      bodyParameters: ['AMOUNT_DUE'],
    }, {
      ...data,
      source: {},
    })
  );
});

test('WhatsApp: permite modelo sem parâmetros', () => {
  assert.deepEqual(
    buildWhatsAppParameters({
      kind: 'BIRTHDAY',
      bodyParameters: [],
    }, data),
    []
  );
});
