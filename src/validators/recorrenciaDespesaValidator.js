import {
  parseChargeId,
  parseChargeDate,
} from './cobrancaValidator.js';

import { parseMoney } from './caixaValidator.js';

import { parsePage } from '../utils/pagination.js';

import {
  parseExpenseCategoryQuery,
} from './contaPagarValidator.js';

import {
  expenseOccurrenceAt,
} from '../utils/recorrenciaDespesa.js';

const fields = [
  'categoryId',
  'description',
  'beneficiary',
  'mode',
  'frequency',
  'fixedAmount',
  'firstDueDate',
  'anchorDay',
  'endDate',
];

function object(input, allowed) {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some(key => !allowed.includes(key))
  ) {
    throw new Error('Dados inválidos');
  }
}

function text(value, max, optional = false) {
  if (optional && value == null) return null;

  if (
    typeof value !== 'string' ||
    value.trim().length > max ||
    value.includes('\0')
  ) {
    throw new Error('Texto inválido');
  }

  const normalized = value.trim();

  if (optional && !normalized) return null;

  if (!normalized) {
    throw new Error('Texto obrigatório');
  }

  return normalized;
}

function operationKey(value) {
  if (
    typeof value !== 'string' ||
    !/^[A-Za-z0-9_-]{8,120}$/.test(value)
  ) {
    throw new Error('Chave de operação inválida');
  }

  return value;
}

function version(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ||
    Number.isNaN(new Date(value).getTime()) ||
    new Date(value).toISOString() !== value
  ) {
    throw new Error('Versão da recorrência inválida');
  }

  return value;
}

function ruleData(input) {
  if (!['FIXED', 'VARIABLE'].includes(input.mode)) {
    throw new Error('Modalidade inválida');
  }

  if (
    !['WEEKLY', 'MONTHLY', 'YEARLY'].includes(input.frequency)
  ) {
    throw new Error('Periodicidade inválida');
  }

  if (
    input.mode === 'VARIABLE' &&
    input.fixedAmount != null
  ) {
    throw new Error('Despesa variável não possui valor fixo');
  }

  const data = {
    categoryId: parseChargeId(input.categoryId),
    description: text(input.description, 300),
    beneficiary: text(input.beneficiary, 200, true),

    mode: input.mode,
    frequency: input.frequency,

    fixedAmount: input.mode === 'FIXED'
      ? parseMoney(input.fixedAmount, { allowZero: false })
      : null,

    firstDueDate: parseChargeDate(input.firstDueDate),

    anchorDay: input.anchorDay ?? null,

    endDate: parseChargeDate(input.endDate, {
      optional: true,
    }),
  };

  // Valida calendário, âncora e intervalo.
  expenseOccurrenceAt(data);

  return data;
}

export function parseExpenseRuleCreate(input) {
  object(input, [...fields, 'operationKey']);

  return {
    ...ruleData(input),
    operationKey: operationKey(input.operationKey),
  };
}

export function parseExpenseRuleUpdate(input) {
  object(input, [...fields, 'expectedUpdatedAt']);

  return {
    ...ruleData(input),
    expectedUpdatedAt: version(input.expectedUpdatedAt),
  };
}

export function parseExpenseRuleStatus(input) {
  object(input, ['active', 'expectedUpdatedAt']);

  if (typeof input.active !== 'boolean') {
    throw new Error('Situação inválida');
  }

  return {
    active: input.active,
    expectedUpdatedAt: version(input.expectedUpdatedAt),
  };
}

export function parseExpenseRuleQuery(input = {}) {
  return parseExpenseCategoryQuery(input);
}

export function parseExpenseOccurrenceConfirm(input) {
  object(input, ['amount', 'operationKey']);

  return {
    amount: parseMoney(input.amount, {
      allowZero: false,
    }),

    operationKey: operationKey(input.operationKey),
  };
}

export function parseExpenseOccurrenceQuery(input = {}) {
  object(input, ['page', 'ruleId', 'status']);

  if (Object.values(input).some(value => typeof value !== 'string')) {
    throw new Error('Consulta inválida');
  }

  const page = parsePage(input.page);

  const status = input.status ?? 'PENDING';

  if (
    page === null ||
    !['ALL', 'PENDING', 'GENERATED', 'SKIPPED'].includes(status)
  ) {
    throw new Error('Consulta inválida');
  }

  return {
    page,
    status,

    ruleId: input.ruleId
      ? parseChargeId(input.ruleId)
      : null,
  };
}