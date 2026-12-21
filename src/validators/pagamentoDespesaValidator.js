import {
  CASH_PAYMENT_METHODS,
  parseMoney,
  moneyToCents,
  centsToMoney,
} from './caixaValidator.js';

import {
  parseChargeId,
  parseChargeDate,
} from './cobrancaValidator.js';

import { parsePage } from '../utils/pagination.js';

export const EXPENSE_PAYMENT_SOURCES = [
  'CASH_SESSION',
  'EXTERNAL',
];

function validateObject(input, fields) {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some(key => !fields.includes(key))
  ) {
    throw new Error('Dados inválidos');
  }
}

function optionalText(value, max = 1000) {
  if (value == null) return null;

  if (
    typeof value !== 'string' ||
    value.includes('\0') ||
    value.trim().length > max
  ) {
    throw new Error('Texto inválido');
  }

  return value.trim() || null;
}

function parseOperationKey(value) {
  if (
    typeof value !== 'string' ||
    !/^[A-Za-z0-9_-]{8,120}$/.test(value)
  ) {
    throw new Error('Chave de operação inválida');
  }

  return value;
}

function todayCivil() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const fields = Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );

  return `${fields.year}-${fields.month}-${fields.day}`;
}

// Distribuição exata em centavos.

function parseAllocations(input) {
  if (!Array.isArray(input) || !input.length) {
    throw new Error('Informe as contas a pagar');
  }

  const allocations = input.map(item => {
    validateObject(item, ['payableId', 'amount']);

    return {
      payableId: parseChargeId(item.payableId),

      amount: parseMoney(item.amount, {
        allowZero: false,
        allowNegative: false,
      }),
    };
  }).sort((a, b) =>
    a.payableId.localeCompare(b.payableId)
  );

  if (
    new Set(allocations.map(item => item.payableId)).size
      !== allocations.length
  ) {
    throw new Error('Contas a pagar duplicadas');
  }

  const amount = centsToMoney(
    allocations.reduce(
      (sum, item) => sum + moneyToCents(item.amount),
      0n
    )
  );

  return { allocations, amount };
}

// Registro de pagamento.

export function parseExpensePaymentCreate(input) {
  validateObject(input, [
    'source',
    'sessionId',
    'method',
    'paidDate',
    'note',
    'operationKey',
    'allocations',
  ]);

  if (!EXPENSE_PAYMENT_SOURCES.includes(input.source)) {
    throw new Error('Origem do pagamento inválida');
  }

  if (!CASH_PAYMENT_METHODS.includes(input.method)) {
    throw new Error('Forma de pagamento inválida');
  }

  let sessionId = null;
  let paidDate = null;

  if (input.source === 'CASH_SESSION') {
    sessionId = parseChargeId(input.sessionId);

    if (input.paidDate != null) {
      throw new Error(
        'A data do pagamento pelo caixa é automática'
      );
    }
  } else {
    if (input.sessionId != null) {
      throw new Error(
        'Pagamento externo não pode movimentar o caixa'
      );
    }

    paidDate = parseChargeDate(input.paidDate)
      .toISOString()
      .slice(0, 10);

    if (paidDate > todayCivil()) {
      throw new Error(
        'Data do pagamento não pode ser futura'
      );
    }
  }

  return {
    source: input.source,
    sessionId,
    method: input.method,
    paidDate,
    note: optionalText(input.note),
    operationKey: parseOperationKey(input.operationKey),
    ...parseAllocations(input.allocations),
  };
}

// Estorno de pagamento de despesa.

export function parseExpensePaymentReversal(input) {
  validateObject(input, [
    'sessionId',
    'reason',
    'operationKey',
    'allocations',
  ]);

  return {
    sessionId: input.sessionId == null
      ? null
      : parseChargeId(input.sessionId),

    reason: optionalText(input.reason),

    operationKey: parseOperationKey(input.operationKey),

    ...parseAllocations(input.allocations),
  };
}

// Consulta do histórico.

export function parseExpensePaymentQuery(input = {}) {
  validateObject(input, [
    'page',
    'payableId',
    'source',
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

  const source = input.source || null;
  const method = input.method || null;

  if (source && !EXPENSE_PAYMENT_SOURCES.includes(source)) {
    throw new Error('Origem do pagamento inválida');
  }

  if (method && !CASH_PAYMENT_METHODS.includes(method)) {
    throw new Error('Forma de pagamento inválida');
  }

  const from = parseChargeDate(input.from, {
    optional: true,
  });

  const to = parseChargeDate(input.to, {
    optional: true,
  });

  if (from && to && from > to) {
    throw new Error('Período inválido');
  }

  return {
    page,
    source,
    method,
    from,
    to,
    payableId: input.payableId
      ? parseChargeId(input.payableId)
      : null,
  };
}