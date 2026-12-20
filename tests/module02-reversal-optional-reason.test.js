import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { parsePaymentReversal } from '../src/validators/estornoValidator.js';

test('estorno: justificativa opcional com texto interno e validação de tipo', () => {
  const input = {
    sessionId: randomUUID(), operationKey: randomUUID(),
    allocations: [{ chargeId: randomUUID(), amount: '10.00' }],
  };
  for (const reason of [undefined, null, '', '   ']) {
    assert.equal(parsePaymentReversal({ ...input, reason }).reason, 'Estorno de recebimento');
  }
  assert.equal(parsePaymentReversal({ ...input, reason: '  Ajuste  ' }).reason, 'Ajuste');
  assert.throws(() => parsePaymentReversal({ ...input, reason: 12 }));
  assert.throws(() => parsePaymentReversal({ ...input, reason: 'x'.repeat(1001) }));
});
