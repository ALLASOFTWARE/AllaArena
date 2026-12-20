import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { parsePaymentReversal } from '../src/validators/estornoValidator.js';
import { allocationBalance, paymentBalanceFields, serializeAllocationBalance, sumNetAllocations } from '../src/services/paymentBalanceService.js';

test('estorno: valor é derivado da soma exata e campos de autoridade são recusados', () => {
  const charge1 = randomUUID(), charge2 = randomUUID();
  const input = {
    sessionId: randomUUID(), operationKey: randomUUID(), reason: '  Correção  ',
    allocations: [{ chargeId: charge1, amount: '0.10' }, { chargeId: charge2, amount: '0.20' }],
  };
  const parsed = parsePaymentReversal(input);
  assert.equal(parsed.amount, '0.30');
  assert.equal(parsed.reason, 'Correção');
  assert.throws(() => parsePaymentReversal({ ...input, amount: '1.00' }), /Dados inválidos/);
  assert.throws(() => parsePaymentReversal({ ...input, method: 'PIX' }), /Dados inválidos/);
  assert.throws(() => parsePaymentReversal({ ...input, arenaId: randomUUID() }), /Dados inválidos/);
  assert.equal(parsePaymentReversal({ ...input, reason: ' ' }).reason, 'Estorno de recebimento');
  assert.equal(parsePaymentReversal({ ...input, reason: undefined }).reason, 'Estorno de recebimento');
  assert.throws(() => parsePaymentReversal({ ...input, reason: 123 }), /Justificativa inválida/);
  assert.throws(() => parsePaymentReversal({ ...input, allocations: [input.allocations[0], input.allocations[0]] }), /duplicadas/);
  assert.throws(() => parsePaymentReversal({ ...input, allocations: [{ chargeId: charge1, amount: '0.00' }] }));
  assert.throws(() => parsePaymentReversal({ ...input, allocations: [{ chargeId: charge1, amount: '-0.01' }] }));
  assert.throws(() => parsePaymentReversal({ ...input, allocations: [] }));
});

test('estorno: saldo líquido preserva o lançamento original e rejeita inconsistência', () => {
  const a = { id: 'a', amount: '40.00', reversals: [{ amount: '10.00' }, { amount: '5.00' }] };
  const b = { id: 'b', amount: '20.00', reversals: [] };
  assert.deepEqual(allocationBalance(a), { original: 4000n, reversed: 1500n, net: 2500n });
  assert.equal(sumNetAllocations([a, b]), 4500n);
  assert.deepEqual(serializeAllocationBalance(a), {
    id: 'a', amount: '40.00', reversedAmount: '15.00', netAmount: '25.00',
  });
  assert.deepEqual(paymentBalanceFields([a, b]), {
    reversedAmount: '15.00', netAmount: '45.00', reversalStatus: 'PARTIAL',
  });
  assert.equal(paymentBalanceFields([b]).reversalStatus, 'NONE');
  assert.equal(paymentBalanceFields([{ ...b, reversals: [{ amount: '20.00' }] }]).reversalStatus, 'FULL');
  assert.throws(() => allocationBalance({ ...a, reversals: [{ amount: '40.01' }] }), /inconsistente/);
});
