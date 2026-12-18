import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { parsePaymentCreate } from '../src/validators/pagamentoValidator.js';

test('Validação de recebimentos conserva centavos e recusa excessos, duplicatas e campos de autoridade', () => {
  const chargeId = randomUUID();
  const input = { sessionId: randomUUID(), payerName: 'Pagador', method: 'CASH', amount: '60.00', tenderedAmount: '100.00', changeAmount: '40.00', operationKey: randomUUID(), allocations: [{ chargeId, amount: '60.00' }] };
  assert.equal(parsePaymentCreate(input).amount, '60.00');
  assert.throws(() => parsePaymentCreate({ ...input, method: 'PIX' }), /Troco/);
  assert.throws(() => parsePaymentCreate({ ...input, changeAmount: '0' }), /inconsistentes/);
  assert.throws(() => parsePaymentCreate({ ...input, arenaId: randomUUID() }), /Dados inválidos/);
  assert.throws(() => parsePaymentCreate({ ...input, amount: 60 }), /monetário/);
  assert.throws(() => parsePaymentCreate({ ...input, allocations: [input.allocations[0], input.allocations[0]] }), /duplicadas/);
  assert.throws(() => parsePaymentCreate({ ...input, allocations: [{ chargeId, amount: '59.99' }] }), /alocações/);
});
