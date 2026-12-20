import test from 'node:test';
import assert from 'node:assert/strict';
import { receiptCents, receiptDecimal, mergeReceipt, reversalAllocations } from '../frontend/src/components/financeiro/receiptReversalUtils.js';

const items = [
  { chargeId: 'a', amount: '40.00', reversedAmount: '15.00', netAmount: '25.00' },
  { chargeId: 'b', amount: '20.00', reversedAmount: '0.00', netAmount: '20.00' },
];
test('interface: estorno integral considera somente o líquido e parcial mantém centavos exatos', () => {
  assert.deepEqual(reversalAllocations(items, 'full', {}), [
    { chargeId: 'a', amount: '25.00' }, { chargeId: 'b', amount: '20.00' },
  ]);
  const partial = reversalAllocations(items, 'partial', { a: '0,10', b: '0.20' });
  assert.equal(receiptDecimal(partial.reduce((sum, a) => sum + receiptCents(a.amount), 0n)), '0.30');
  assert.throws(() => reversalAllocations(items, 'partial', { a: '25.01' }));
  assert.throws(() => reversalAllocations(items, 'partial', { a: '-1' }));
  assert.throws(() => reversalAllocations(items, 'partial', {}));
});
test('interface: detalhe de ficha preserva o escopo de alocações, inclusive em estorno misto histórico', () => {
  const fresh = { allocations: items, amount: '60.00', reversedAmount: '15.00', netAmount: '45.00', note: 'Geral', tenderedAmount: '70.00',
    reversals: [{ id: 'r', amount: '20.00', allocations: [{ chargeId: 'a', amount: '15.00' }, { chargeId: 'b', amount: '5.00' }] }],
  };
  const row = { allocations: [{ ...items[0], charge: { description: 'Água' } }] };
  const scoped = mergeReceipt(row, fresh, true);
  assert.equal(scoped.amount, '40.00');
  assert.equal(scoped.netAmount, '25.00');
  assert.equal(scoped.reversedAmount, '15.00');
  assert.equal(scoped.note, null);
  assert.equal(scoped.tenderedAmount, null);
  assert.equal(scoped.allocations.length, 1);
  assert.equal(scoped.allocations[0].charge.description, 'Água');
  assert.equal(scoped.reversals[0].amount, '15.00');
  assert.equal(scoped.reversals[0].allocations.length, 1);
});
