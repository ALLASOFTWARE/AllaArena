import { WhatsAppError } from '../validators/whatsappValidator.js';

const dayMs = 86400000;

function validDays(value) {
  return Number.isInteger(value) && value >= 1 && value <= 30;
}

export function parseMonthlyReminderPolicy(input) {
  const fields = [
    'expectedVersion',
    'monthlyBeforeDays',
    'monthlyAfterDays',
  ];

  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).length !== fields.length ||
    !fields.every(field => Object.hasOwn(input, field)) ||
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    input.expectedVersion >= 2147483647 ||
    !validDays(input.monthlyBeforeDays) ||
    !validDays(input.monthlyAfterDays)
  ) {
    throw new WhatsAppError(400, 'Intervalos de lembrete inválidos');
  }

  return {
    expectedVersion: input.expectedVersion,
    monthlyBeforeDays: input.monthlyBeforeDays,
    monthlyAfterDays: input.monthlyAfterDays,
  };
}

function validCivilDate(date) {
  return date instanceof Date &&
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(11) === '00:00:00.000Z';
}

export function monthlyReminderTargets(today, policy) {
  if (
    !validCivilDate(today) ||
    !validDays(policy.monthlyBeforeDays) ||
    !validDays(policy.monthlyAfterDays)
  ) {
    throw new Error('Data ou política inválida');
  }

  return [
    {
      kind: 'MONTHLY_BEFORE_DUE',
      dueDate: new Date(
        today.getTime() + policy.monthlyBeforeDays * dayMs
      ),
    },
    {
      kind: 'MONTHLY_DUE',
      dueDate: new Date(today),
    },
    {
      kind: 'MONTHLY_OVERDUE',
      dueDate: new Date(
        today.getTime() - policy.monthlyAfterDays * dayMs
      ),
    },
  ];
}

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function brazilScheduledAt(date, minute) {
  if (
    !validCivilDate(date) ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute >= 1440
  ) {
    throw new Error('Horário de envio inválido');
  }

  const desired = date.getTime() + minute * 60000;

  let instant = desired;

  // Converte horário civil usando o fuso configurado,
  // sem aplicar um deslocamento UTC fixo.

  for (let i = 0; i < 4; i++) {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(instant))
        .map(p => [p.type, p.value])
    );

    const represented = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute)
    );

    const difference = desired - represented;

    if (difference === 0) {
      return new Date(instant);
    }

    instant += difference;
  }

  throw new Error('Horário civil indisponível');
}
