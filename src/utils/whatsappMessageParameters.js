import {
  templateParameters,
} from '../validators/whatsappTemplateValidator.js';

function text(value) {
  if (typeof value !== 'string') {
    throw new Error('Parâmetro inválido');
  }

  const result = value.replace(/\s+/g, ' ').trim();

  if (!result || result.length > 500) {
    throw new Error('Parâmetro inválido');
  }

  return result;
}

function money(value) {
  if (
    typeof value !== 'string' ||
    !/^\d+\.\d{2}$/.test(value)
  ) {
    throw new Error('Valor monetário inválido');
  }

  const [integer, cents] = value.split('.');

  const formatted = integer.replace(
    /\B(?=(\d{3})+(?!\d))/g,
    '.'
  );

  return `R$ ${formatted},${cents}`;
}

function date(value) {
  if (
    !(value instanceof Date) ||
    !Number.isFinite(value.getTime())
  ) {
    throw new Error('Data inválida');
  }

  return value.toISOString()
    .slice(0, 10)
    .split('-')
    .reverse()
    .join('/');
}

function time(value) {
  if (
    !Number.isInteger(value) ||
    value < 0 ||
    value > 1440
  ) {
    throw new Error('Horário inválido');
  }

  const hour = String(
    Math.floor(value / 60)
  ).padStart(2, '0');

  const minute = String(
    value % 60
  ).padStart(2, '0');

  return `${hour}:${minute}`;
}

export function buildWhatsAppParameters(
  template,
  { clientName, arenaName, source }
) {
  if (
    !template ||
    !Object.hasOwn(templateParameters, template.kind) ||
    !Array.isArray(template.bodyParameters) ||
    template.bodyParameters.length > 12
  ) {
    throw new Error('Modelo inválido');
  }

  const values = {
    CLIENT_NAME: () => text(clientName),
    ARENA_NAME: () => text(arenaName),

    DUE_DATE: () => date(source.dueDate),
    AMOUNT_DUE: () => money(source.amountDue),

    CREDIT_BALANCE: () => money(source.creditBalance),

    RESERVATION_DATE: () =>
      date(source.reservationDate),

    RESERVATION_START: () =>
      time(source.reservationStartMinute),

    RESERVATION_END: () =>
      time(source.reservationEndMinute),

    COURT_NAME: () => text(source.courtName),

    PAYMENT_AMOUNT: () => money(source.paymentAmount),
    PAYMENT_DATE: () => date(source.paymentDate),
  };

  return template.bodyParameters.map(key => {
    if (!templateParameters[template.kind].includes(key)) {
      throw new Error('Parâmetro incompatível');
    }

    return values[key]();
  });
}
