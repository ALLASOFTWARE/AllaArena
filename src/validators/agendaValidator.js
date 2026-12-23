import {
  parseChargeId, parseChargeDate,
} from './cobrancaValidator.js';

import { validateInterval } from '../utils/agenda.js';
import { todayBrazil } from '../utils/mensalidade.js';

function object(input, allowed) {
  if (!input || typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).some(k => !allowed.includes(k))) {
    throw new Error('Dados inválidos');
  }
}

function optionalText(value, max) {
  if (value == null) return null;
  if (typeof value !== 'string' ||
      value.includes('\0') || value.trim().length > max) {
    throw new Error('Texto inválido');
  }
  return value.trim() || null;
}

function interval(input) {
  const { startMinute, endMinute } = input;
  validateInterval(startMinute, endMinute);
  return { startMinute, endMinute };
}

function version(value) {
  if (!Number.isSafeInteger(value) || value < 1 || value >= 2147483647) {
    throw new Error('Versão inválida');
  }
  return value;
}

export function parseReservation(input) {
  object(input, [
    'courtId', 'clientId', 'name', 'note', 'date',
    'startMinute', 'endMinute', 'weeks', 'operationKey',
  ]);

  const clientId = input.clientId == null
    ? null : parseChargeId(input.clientId);

  const name = optionalText(input.name, 200);
  if (!name && !clientId) throw new Error('Identifique o cliente');

  const weeks = input.weeks ?? 1;
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 52) {
    throw new Error('Quantidade de semanas inválida');
  }

  if (typeof input.operationKey !== 'string' ||
      !/^[A-Za-z0-9_-]{8,120}$/.test(input.operationKey)) {
    throw new Error('Chave de operação inválida');
  }

  return {
    courtId: parseChargeId(input.courtId),
    clientId, name,
    note: optionalText(input.note, 500),
    date: parseChargeDate(input.date).toISOString().slice(0, 10),
    ...interval(input), weeks,
    operationKey: input.operationKey,
  };
}

export function parseAgendaQuery(input = {}) {
  object(input, ['from', 'to', 'courtId']);

  const from = input.from == null
    ? todayBrazil() : parseChargeDate(input.from);

  const to = input.to == null
    ? from : parseChargeDate(input.to);

  if (to < from || (to - from) / 86400000 > 30) {
    throw new Error('Selecione um período de até 31 dias');
  }

  return {
    from, to,
    courtId: input.courtId == null
      ? null : parseChargeId(input.courtId),
  };
}

export function parseMove(input) {
  object(input, [
    'courtId', 'date', 'startMinute', 'endMinute',
    'expectedVersion',
  ]);

  return {
    courtId: parseChargeId(input.courtId),
    date: parseChargeDate(input.date),
    ...interval(input),
    expectedVersion: version(input.expectedVersion),
  };
}

export function parseCancel(input) {
  object(input, ['expectedVersion', 'reason']);

  return {
    expectedVersion: version(input.expectedVersion),
    reason: optionalText(input.reason, 500),
  };
}

export function parseGroupLink(input) {
  object(input, ['courtId', 'expectedUpdatedAt']);

  const value = input.expectedUpdatedAt;

  if (typeof value !== 'string' ||
      Number.isNaN(Date.parse(value)) ||
      new Date(value).toISOString() !== value) {
    throw new Error('Versão inválida');
  }

  return {
    courtId: input.courtId === null
      ? null : parseChargeId(input.courtId),
    expectedUpdatedAt: value,
  };
}

export function parseRelease(input) {
  object(input, [
    'date', 'startMinute', 'endMinute', 'released',
  ]);

  if (typeof input.released !== 'boolean') {
    throw new Error('Situação inválida');
  }

  return {
    date: parseChargeDate(input.date),
    ...interval(input),
    released: input.released,
  };
}
