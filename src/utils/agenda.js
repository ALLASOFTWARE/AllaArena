import {
  parseChargeDate,
} from '../validators/cobrancaValidator.js';

import {
  moneyToCents,
  centsToMoney,
  parseMoney,
} from '../validators/caixaValidator.js';

export function overlaps(first, second) {
  return first.startMinute < second.endMinute &&
    second.startMinute < first.endMinute;
}

export function addDays(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function weeklyDates(value, weeks = 1) {
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 52) {
    throw new Error('Quantidade de semanas inválida');
  }

  const date = parseChargeDate(value);

  return Array.from(
    { length: weeks },
    (_, index) => addDays(date, index * 7)
  );
}

export function validateInterval(startMinute, endMinute) {
  if (
    !Number.isInteger(startMinute) ||
    !Number.isInteger(endMinute) ||
    startMinute < 0 ||
    endMinute > 1440 ||
    startMinute >= endMinute
  ) {
    throw new Error('Horário inválido');
  }
}

export function reservationAmount(rate, startMinute, endMinute) {
  validateInterval(startMinute, endMinute);

  const cents = moneyToCents(parseMoney(rate));
  const minutes = BigInt(endMinute - startMinute);

  const total = (cents * minutes + 30n) / 60n;

  return parseMoney(centsToMoney(total));
}

export function civilDate(date) {
  return date.toISOString().slice(0, 10);
}
