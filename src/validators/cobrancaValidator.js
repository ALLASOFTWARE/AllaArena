import {
  isValidId,
} from './commonValidator.js';

import {
  parseMoney,
} from './caixaValidator.js';

import {
  parsePage,
} from '../utils/pagination.js';

// Categorias financeiras

export const CHARGE_CATEGORIES = [
  'CONSUMPTION',
  'MEMBERSHIP',
  'TUITION',
  'LESSON',
  'COURT_RENTAL',
  'DAY_USE',
  'OTHER',
];

// Filtros disponíveis inicialmente

export const CHARGE_FILTERS = [
  'ALL',
  'OPEN',
  'OVERDUE',
  'PARTIAL',
  'PAID',
  'CANCELED',
];

// Validação de objetos e campos permitidos

function validateObject(input, allowedFields) {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some(
      key => !allowedFields.includes(key)
    )
  ) {
    throw new Error('Dados inválidos');
  }
}

// Identificadores

export function parseChargeId(value) {
  if (!isValidId(value)) {
    throw new Error('Identificador inválido');
  }

  return value.toLowerCase();
}

// Campos de texto

function requiredText(value, maxLength) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.trim().length > maxLength
  ) {
    throw new Error('Texto inválido');
  }

  return value.trim();
}

// Chaves de idempotência

function parseOperationKey(value) {
  if (
    typeof value !== 'string' ||
    !/^[A-Za-z0-9_-]{8,120}$/.test(value)
  ) {
    throw new Error('Chave de operação inválida');
  }

  return value;
}

// Datas civis, sem interferência de fuso horário

export function parseChargeDate(
  value,
  { optional = false } = {}
) {
  if (
    optional &&
    (
      value === undefined ||
      value === null ||
      value === ''
    )
  ) {
    return null;
  }

  if (
    typeof value !== 'string' ||
    !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    throw new Error('Data inválida');
  }

  const date = new Date(
    `${value}T00:00:00.000Z`
  );

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error('Data inválida');
  }

  return date;
}

// Criação de cobrança manual

export function parseChargeCreate(input) {
  validateObject(input, [
    'clientId',
    'description',
    'amount',
    'competenceDate',
    'dueDate',
    'operationKey',
  ]);

  return {
    clientId: parseChargeId(
      input.clientId
    ),

    description:
      input.description == null ||
      (typeof input.description === 'string' &&
        !input.description.trim())
        ? 'Cobrança avulsa'
        : requiredText(input.description, 300),

    amount: parseMoney(
      input.amount,
      {
        allowZero: false,
        allowNegative: false,
      }
    ),

    competenceDate: parseChargeDate(
      input.competenceDate
    ),

    dueDate: parseChargeDate(
      input.dueDate,
      {
        optional: true,
      }
    ),

    operationKey: parseOperationKey(
      input.operationKey
    ),
  };
}

// Cancelamento de cobrança

export function parseChargeCancellation(input) {
  validateObject(input, [
    'cancelKey',
    'cancelReason',
  ]);

  return {
    cancelKey: parseOperationKey(
      input.cancelKey
    ),

    cancelReason: (input.cancelReason == null || input.cancelReason === '' ||
      (typeof input.cancelReason === 'string' && !input.cancelReason.trim()))
      ? 'Cancelamento de cobrança — motivo não informado (automático)'
      : requiredText(input.cancelReason, 1000),
  };
}

// Filtros de contas a receber

export function parseChargeQuery(input = {}) {
  validateObject(input, [
    'page',
    'search',
    'clientId',
    'category',
    'status',
    'from',
    'to',
  ]);

  const page = parsePage(input.page);

  if (page === null) {
    throw new Error('Consulta inválida');
  }

  const search = input.search ?? '';

  if (
    typeof search !== 'string' ||
    search.length > 120
  ) {
    throw new Error('Consulta inválida');
  }

  const status = input.status ?? 'ALL';

  if (!CHARGE_FILTERS.includes(status)) {
    throw new Error('Situação inválida');
  }

  const category = input.category;

  if (
    category !== undefined &&
    category !== '' &&
    !CHARGE_CATEGORIES.includes(category)
  ) {
    throw new Error('Categoria inválida');
  }

  const from = parseChargeDate(
    input.from,
    { optional: true }
  );

  const to = parseChargeDate(
    input.to,
    { optional: true }
  );

  if (from && to && from > to) {
    throw new Error('Período inválido');
  }

  return {
    page,

    search: search.trim(),

    clientId: input.clientId
      ? parseChargeId(input.clientId)
      : null,

    category: category || null,

    status,

    from,

    to,
  };
}

// Validação dos filtros de recebimentos

export function parsePaymentQuery(input = {}) {
  object(input, [
    'page',
    'search',
    'clientId',
    'chargeId',
    'method',
    'from',
    'to',
  ]);

  if (
    Object.values(input).some(
      value => typeof value !== 'string'
    )
  ) {
    throw new Error('Consulta inválida');
  }

  const page = parsePage(input.page);

  if (page === null) {
    throw new Error('Consulta inválida');
  }

  const search = (input.search ?? '').trim();

  if (search.length > 120) {
    throw new Error('Consulta inválida');
  }

  const method = input.method || null;

  if (
    method &&
    !CASH_PAYMENT_METHODS.includes(method)
  ) {
    throw new Error(
      'Forma de pagamento inválida'
    );
  }

  const from = parseChargeDate(
    input.from,
    { optional: true }
  );

  const to = parseChargeDate(
    input.to,
    { optional: true }
  );

  if (from && to && from > to) {
    throw new Error('Período inválido');
  }

  return {
    page,

    search,

    clientId: input.clientId
      ? parseChargeId(input.clientId)
      : null,

    chargeId: input.chargeId
      ? parseChargeId(input.chargeId)
      : null,

    method,

    from,

    to,
  };
}