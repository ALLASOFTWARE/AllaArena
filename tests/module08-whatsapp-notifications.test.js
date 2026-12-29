import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseNotificationPolicy,
  notificationSchedule,
} from '../src/utils/whatsappNotifications.js';

const connection = {
  active: true,
  automationEnabled: true,
  status: 'CONNECTED',
  automationStartedAt: new Date('2026-12-01T00:00:00Z'),
  windowStartMinute: 480,
  windowEndMinute: 1080,
  defaultSendMinute: 540,
  creditWeekDay: 1,
  reservationReminderDays: 1,
};

test('WhatsApp: valida política de notificações', () => {
  const input = {
    expectedVersion: 1,
    creditWeekDay: 1,
    reservationReminderDays: 1,
  };

  assert.deepEqual(
    parseNotificationPolicy(input),
    input
  );

  assert.throws(() =>
    parseNotificationPolicy({
      ...input,
      creditWeekDay: 7,
    })
  );

  assert.throws(() =>
    parseNotificationPolicy({
      ...input,
      reservationReminderDays: 8,
    })
  );

  assert.throws(() =>
    parseNotificationPolicy({
      ...input,
      active: true,
    })
  );
});

test('WhatsApp: fiado somente no dia configurado', () => {
  assert.ok(notificationSchedule(
    connection,
    'CREDIT_REMINDER',
    new Date('2026-12-28T12:00:00Z')
  ));

  assert.equal(notificationSchedule(
    connection,
    'CREDIT_REMINDER',
    new Date('2026-12-29T12:00:00Z')
  ), null);
});

test('WhatsApp: confirmação aguarda abertura da janela', () => {
  const result = notificationSchedule(
    connection,
    'PAYMENT_CONFIRMATION',
    new Date('2026-12-29T09:00:00Z')
  );

  assert.equal(
    result.scheduledAt.toISOString(),
    '2026-12-29T11:00:00.000Z'
  );
});

test('WhatsApp: reserva respeita virada do ano', () => {
  const result = notificationSchedule(
    connection,
    'RESERVATION_REMINDER',
    new Date('2026-12-31T12:00:00Z')
  );

  assert.equal(
    result.reservationDate.toISOString().slice(0, 10),
    '2027-01-01'
  );
});

test('WhatsApp: após horário permitido não agenda', () => {
  assert.equal(notificationSchedule(
    connection,
    'PAYMENT_CONFIRMATION',
    new Date('2026-12-29T21:00:00Z')
  ), null);
});

test('WhatsApp: automação exige ativação explícita', () => {
  assert.equal(notificationSchedule(
    {
      ...connection,
      automationStartedAt: null,
    },
    'PAYMENT_CONFIRMATION',
    new Date('2026-12-29T12:00:00Z')
  ), null);
});
