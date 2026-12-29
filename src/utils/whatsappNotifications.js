import { WhatsAppError } from '../validators/whatsappValidator.js';
import { todayBrazil } from './mensalidade.js';
import { brazilScheduledAt } from './whatsappMonthly.js';

export const notificationKinds = Object.freeze([
  'CREDIT_REMINDER',
  'RESERVATION_CONFIRMATION',
  'RESERVATION_REMINDER',
  'PAYMENT_CONFIRMATION',
]);

export function parseNotificationPolicy(input) {
  const fields = [
    'expectedVersion',
    'creditWeekDay',
    'reservationReminderDays',
  ];

  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).length !== fields.length ||
    !fields.every(k => Object.hasOwn(input, k))
  ) {
    throw new WhatsAppError(400, 'Configuração inválida');
  }

  const {
    expectedVersion,
    creditWeekDay,
    reservationReminderDays,
  } = input;

  if (
    !Number.isInteger(expectedVersion) ||
    expectedVersion < 0 ||
    expectedVersion > 2147483647 ||
    !Number.isInteger(creditWeekDay) ||
    creditWeekDay < 0 ||
    creditWeekDay > 6 ||
    !Number.isInteger(reservationReminderDays) ||
    reservationReminderDays < 0 ||
    reservationReminderDays > 7
  ) {
    throw new WhatsAppError(400, 'Configuração inválida');
  }

  return {
    expectedVersion,
    creditWeekDay,
    reservationReminderDays,
  };
}

export function addDays(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function notificationSchedule(connection, kind, now) {
  if (
    !notificationKinds.includes(kind) ||
    !connection?.active ||
    !connection.automationEnabled ||
    connection.status !== 'CONNECTED' ||
    !connection.automationStartedAt ||
    connection.automationStartedAt > now
  ) {
    return null;
  }

  const today = todayBrazil(now);

  const windowStart = brazilScheduledAt(
    today,
    connection.windowStartMinute
  );

  const windowEnd = connection.windowEndMinute === 1440
    ? brazilScheduledAt(addDays(today, 1), 0)
    : brazilScheduledAt(today, connection.windowEndMinute);

  if (now >= windowEnd) return null;

  if (
    kind === 'CREDIT_REMINDER' &&
    today.getUTCDay() !== connection.creditWeekDay
  ) {
    return null;
  }

  const confirmation = [
    'RESERVATION_CONFIRMATION',
    'PAYMENT_CONFIRMATION',
  ].includes(kind);

  const scheduledAt = confirmation
    ? new Date(Math.max(now.getTime(), windowStart.getTime()))
    : brazilScheduledAt(today, connection.defaultSendMinute);

  return {
    today,
    scheduledAt,
    reservationDate: addDays(
      today,
      connection.reservationReminderDays
    ),
    confirmation,
  };
}
