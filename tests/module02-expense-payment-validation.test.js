import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import {
  parseExpensePaymentCreate,
  parseExpensePaymentReversal,
  parseExpensePaymentQuery,
} from '../src/validators/pagamentoDespesaValidator.js';

const payableId = randomUUID();
const sessionId = randomUUID();

const input = {
  source: 'CASH_SESSION',
  sessionId,
  method: 'CASH',
  operationKey: randomUUID(),
  allocations: [
    { payableId, amount: '10.01' },
    { payableId: randomUUID(), amount: '20.02' },
  ],
};

test('despesas: pagamento conserva centavos e rejeita campos indevidos', () => {
  assert.equal(
    parseExpensePaymentCreate(input).amount,
    '30.03'
  );

  assert.throws(() =>
    parseExpensePaymentCreate({ ...input, arenaId: randomUUID() })
  );

  assert.throws(() =>
    parseExpensePaymentCreate({ ...input, amount: '30.03' })
  );

  assert.throws(() =>
    parseExpensePaymentCreate({
      ...input,
      allocations: [
        { payableId, amount: '10.00' },
        { payableId, amount: '20.00' },
      ],
    })
  );

  assert.throws(() =>
    parseExpensePaymentCreate({
      ...input,
      allocations: [{ payableId, amount: '-1.00' }],
    })
  );
});

test('despesas: pagamento externo não exige caixa e permite data anterior', () => {
  const external = {
    ...input,
    source: 'EXTERNAL',
    sessionId: null,
    paidDate: '2020-01-01',
  };

  const result = parseExpensePaymentCreate(external);

  assert.equal(result.sessionId, null);
  assert.equal(result.paidDate, '2020-01-01');
  assert.equal(result.amount, '30.03');

  assert.throws(() =>
    parseExpensePaymentCreate({
      ...external,
      sessionId,
    })
  );

  assert.throws(() =>
    parseExpensePaymentCreate({
      ...external,
      paidDate: '9999-12-31',
    })
  );

  assert.throws(() =>
    parseExpensePaymentCreate({
      ...input,
      paidDate: '2020-01-01',
    })
  );
});

test('despesas: estorno aceita justificativa opcional', () => {
  const reversal = {
    operationKey: randomUUID(),
    allocations: [
      { payableId, amount: '5.01' },
    ],
  };

  const result = parseExpensePaymentReversal(reversal);

  assert.equal(result.reason, null);
  assert.equal(result.amount, '5.01');

  assert.throws(() =>
    parseExpensePaymentReversal({
      ...reversal,
      reason: true,
    })
  );

  assert.throws(() =>
    parseExpensePaymentReversal({
      ...reversal,
      source: 'EXTERNAL',
    })
  );
});

test('despesas: filtros de histórico são validados', () => {
  assert.equal(parseExpensePaymentQuery().page, 1);

  assert.equal(
    parseExpensePaymentQuery({
      source: 'EXTERNAL',
    }).source,
    'EXTERNAL'
  );

  assert.throws(() =>
    parseExpensePaymentQuery({ page: '0' })
  );

  assert.throws(() =>
    parseExpensePaymentQuery({ source: 'INVALID' })
  );

  assert.throws(() =>
    parseExpensePaymentQuery({
      from: '2026-12-31',
      to: '2026-01-01',
    })
  );
});