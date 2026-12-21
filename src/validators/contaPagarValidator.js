import { parseChargeId, parseChargeDate } from './cobrancaValidator.js';
import { parseMoney } from './caixaValidator.js';
import { parsePage } from '../utils/pagination.js';

function object(input, fields) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => !fields.includes(key))) {
    throw new Error('Dados inválidos');
  }
}

function text(value, max, optional = false) {
  if (optional && value == null) return null;
  if (typeof value !== 'string' || value.trim().length > max ||
      value.includes('\0')) throw new Error('Texto inválido');
  const normalized = value.trim();
  if (optional && !normalized) return null;
  if (!normalized) throw new Error('Texto inválido');
  return normalized;
}

function key(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{8,120}$/.test(value)) {
    throw new Error('Chave de operação inválida');
  }
  return value;
}

function queryBase(input, fields, statuses) {
  object(input, ['page', 'search', 'status', ...fields]);
  if (Object.values(input).some(value => typeof value !== 'string')) {
    throw new Error('Consulta inválida');
  }
  const page = parsePage(input.page);
  const search = text(input.search ?? '', 120, true) ?? '';
  const status = input.status ?? 'ALL';
  if (page === null || !statuses.includes(status)) throw new Error('Consulta inválida');
  return { page, search, status };
}

export function parseExpenseCategoryCreate(input) {
  object(input, ['name']);
  return { name: text(input.name, 120) };
}

export function parseExpenseCategoryUpdate(input) {
  object(input, ['name', 'active']);
  if (!Object.keys(input).length) throw new Error('Dados inválidos');
  const data = {};
  if ('name' in input) data.name = text(input.name, 120);
  if ('active' in input) {
    if (typeof input.active !== 'boolean') throw new Error('Situação inválida');
    data.active = input.active;
  }
  return data;
}

export function parseExpenseCategoryQuery(input = {}) {
  return queryBase(input, [], ['ALL', 'ACTIVE', 'INACTIVE']);
}

const fields = ['categoryId', 'description', 'beneficiary', 'amount', 'competenceDate', 'dueDate'];
const validators = {
  categoryId: parseChargeId,
  description: value => text(value, 300),
  beneficiary: value => text(value, 200, true),
  amount: value => parseMoney(value, { allowZero: false }),
  competenceDate: parseChargeDate,
  dueDate: value => parseChargeDate(value, { optional: true }),
};

export function parsePayableCreate(input) {
  object(input, [...fields, 'operationKey']);
  return {
    ...Object.fromEntries(fields.map(field => [field, validators[field](input[field])])),
    operationKey: key(input.operationKey),
  };
}

export function parsePayableUpdate(input) {
  object(input, [...fields, 'expectedUpdatedAt']);
  const selected = fields.filter(field => field in input);
  if (!selected.length) throw new Error('Dados inválidos');
  const version = input.expectedUpdatedAt;
  if (typeof version !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(version) ||
      Number.isNaN(new Date(version).getTime()) ||
      new Date(version).toISOString() !== version) {
    throw new Error('Versão da conta inválida');
  }
  return {
    expectedUpdatedAt: version,
    ...Object.fromEntries(selected.map(field => [field, validators[field](input[field])])),
  };
}

export function parsePayableCancel(input) {
  object(input, ['cancelKey', 'cancelReason']);
  return { cancelKey: key(input.cancelKey), cancelReason: text(input.cancelReason, 1000, true) };
}

export function parsePayableQuery(input = {}) {
  const base = queryBase(input, ['categoryId', 'from', 'to'],
    ['ALL', 'OPEN', 'PENDING', 'PARTIAL', 'OVERDUE', 'PAID', 'CANCELED']);
  const from = parseChargeDate(input.from, { optional: true });
  const to = parseChargeDate(input.to, { optional: true });
  if (from && to && from > to) throw new Error('Período inválido');
  return { ...base, categoryId: input.categoryId ? parseChargeId(input.categoryId) : null, from, to };
}
