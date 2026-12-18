import {
  CASH_PAYMENT_METHODS,
  parseMoney,
  moneyToCents,
} from './caixaValidator.js';

import {
  parseChargeId,
  parseChargeDate,
} from './cobrancaValidator.js';

import {
  parsePage,
} from '../utils/pagination.js';

function object(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !fields.includes(key))) throw new Error('Dados inválidos');
}
function optionalText(value, max) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > max) throw new Error('Texto inválido');
  return value.trim() || null;
}
export function parsePaymentCreate(input) {
  object(input, ['sessionId', 'payerClientId', 'payerName', 'method', 'amount', 'tenderedAmount', 'changeAmount', 'note', 'operationKey', 'allocations']);
  if (!CASH_PAYMENT_METHODS.includes(input.method)) throw new Error('Forma de pagamento inválida');
  if (typeof input.operationKey !== 'string' || !/^[A-Za-z0-9_-]{8,120}$/.test(input.operationKey)) throw new Error('Chave de operação inválida');
  const payerClientId = input.payerClientId == null ? null : parseChargeId(input.payerClientId);
  const payerName = optionalText(input.payerName, 200);

  const amount = parseMoney(input.amount, { allowZero: false });
  const tenderedAmount = parseMoney(input.tenderedAmount);
  const changeAmount = parseMoney(input.changeAmount ?? '0');
  if (moneyToCents(tenderedAmount) - moneyToCents(changeAmount) !== moneyToCents(amount)) throw new Error('Valores de pagamento e troco inconsistentes');
  if (input.method !== 'CASH' && moneyToCents(changeAmount) !== 0n) throw new Error('Troco permitido somente em dinheiro');
  if (!Array.isArray(input.allocations) || !input.allocations.length) throw new Error('Informe as alocações');
  const allocations = input.allocations.map(item => {
    object(item, ['chargeId', 'amount']);
    return { chargeId: parseChargeId(item.chargeId), amount: parseMoney(item.amount, { allowZero: false }) };
  }).sort((a, b) => a.chargeId.localeCompare(b.chargeId));
  if (new Set(allocations.map(item => item.chargeId)).size !== allocations.length) throw new Error('Cobranças duplicadas');
  if (allocations.reduce((sum, item) => sum + moneyToCents(item.amount), 0n) !== moneyToCents(amount)) throw new Error('Total das alocações diferente do pagamento');
  return { sessionId: parseChargeId(input.sessionId), payerClientId, payerName, method: input.method, amount, tenderedAmount, changeAmount, note: optionalText(input.note, 1000), operationKey: input.operationKey, allocations };
}

// Escopos de recebimento da ficha financeira

export const PAYMENT_SCOPES = [
  'NON_MONTHLY',
  'MONTHLY',
  'ALL',
];

// Validação da prévia de recebimento automático

export function parsePaymentPreview(input) {
  object(input, [
    'clientId',
    'scope',
    'amount',
  ]);

  const clientId = parseChargeId(
    input.clientId
  );

  if (!PAYMENT_SCOPES.includes(input.scope)) {
    throw new Error(
      'Seleção de cobranças inválida'
    );
  }

  const amount = parseMoney(
    input.amount,
    {
      allowZero: false,
      allowNegative: false,
    }
  );

  return {
    clientId,
    scope: input.scope,
    amount,
  };
}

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