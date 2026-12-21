import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseExpenseRuleCreate,
  parseExpenseRuleUpdate,
  parseExpenseRuleStatus,
  parseExpenseOccurrenceConfirm,
} from '../src/validators/recorrenciaDespesaValidator.js';

const input = {
  categoryId: 'f1234567-abcd-4abc-8abc-123456789abc',
  description: 'Aluguel',
  mode: 'FIXED',
  frequency: 'MONTHLY',
  fixedAmount: '250.50',
  firstDueDate: '2027-01-31',
  anchorDay: 31,
  operationKey: 'recurrence_123',
};

test('recorrência fixa conserva valor e vencimento', () => {
  const result = parseExpenseRuleCreate(input);

  assert.equal(result.fixedAmount, '250.50');
  assert.equal(result.anchorDay, 31);
  assert.equal(result.beneficiary, null);
  assert.equal(result.endDate, null);

  assert.throws(() => parseExpenseRuleCreate({
    ...input,
    fixedAmount: '0.00',
  }));

  assert.throws(() => parseExpenseRuleCreate({
    ...input,
    fixedAmount: 250.50,
  }));
});

test('recorrência variável não possui valor estimado', () => {
  const result = parseExpenseRuleCreate({
    ...input,
    mode: 'VARIABLE',
    fixedAmount: null,
  });

  assert.equal(result.fixedAmount, null);

  assert.throws(() => parseExpenseRuleCreate({
    ...input,
    mode: 'VARIABLE',
  }));
});

test('recorrência rejeita campos de autoridade externa', () => {
  for (const field of [
    'arenaId',
    'createdById',
    'active',
    'id',
    'occurrences',
  ]) {
    assert.throws(() => parseExpenseRuleCreate({
      ...input,
      [field]: true,
    }));
  }
});

test('edição e situação exigem versão válida', () => {
  const expectedUpdatedAt = '2026-12-21T12:00:00.000Z';

  const { operationKey, ...fields } = input;

  assert.equal(
    parseExpenseRuleUpdate({
      ...fields,
      expectedUpdatedAt,
    }).expectedUpdatedAt,
    expectedUpdatedAt
  );

  assert.throws(() => parseExpenseRuleUpdate(fields));

  assert.deepEqual(
    parseExpenseRuleStatus({
      active: false,
      expectedUpdatedAt,
    }),
    { active: false, expectedUpdatedAt }
  );

  assert.throws(() => parseExpenseRuleStatus({
    active: 'false',
    expectedUpdatedAt,
  }));
});

test('confirmação de variável exige valor positivo', () => {
  assert.deepEqual(
    parseExpenseOccurrenceConfirm({
      amount: '49.9',
      operationKey: 'confirm_123',
    }),
    {
      amount: '49.90',
      operationKey: 'confirm_123',
    }
  );

  assert.throws(() => parseExpenseOccurrenceConfirm({
    amount: '0.00',
    operationKey: 'confirm_123',
  }));

  assert.throws(() => parseExpenseOccurrenceConfirm({
    amount: '50.00',
    operationKey: 'confirm_123',
    arenaId: input.categoryId,
  }));
});