import { parseChargeId } from './cobrancaValidator.js';
import { parseMoney, moneyToCents, centsToMoney } from './caixaValidator.js';

function object(input, fields) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => !fields.includes(key))) {
    throw new Error('Dados inválidos');
  }
}

export function parsePaymentReversal(input) {
  object(input, ['sessionId', 'reason', 'operationKey', 'allocations']);
  const sessionId = parseChargeId(input.sessionId);
  if (
    input.reason != null &&
    (typeof input.reason !== 'string' || input.reason.trim().length > 1000)
  ) {
    throw new Error('Justificativa inválida');
  }

  const reason = input.reason?.trim() || 'Estorno de recebimento';
  if (typeof input.operationKey !== 'string' || !/^[A-Za-z0-9_-]{8,120}$/.test(input.operationKey)) {
    throw new Error('Chave de operação inválida');
  }
  if (!Array.isArray(input.allocations) || !input.allocations.length) {
    throw new Error('Informe as alocações do estorno');
  }
  const allocations = input.allocations.map(item => {
    object(item, ['chargeId', 'amount']);
    return {
      chargeId: parseChargeId(item.chargeId),
      amount: parseMoney(item.amount, { allowZero: false, allowNegative: false }),
    };
  }).sort((a, b) => a.chargeId.localeCompare(b.chargeId));
  if (new Set(allocations.map(item => item.chargeId)).size !== allocations.length) {
    throw new Error('Cobranças duplicadas');
  }
  const amount = centsToMoney(allocations.reduce((sum, item) => sum + moneyToCents(item.amount), 0n));
  return { sessionId, reason, operationKey: input.operationKey, allocations, amount };
}
