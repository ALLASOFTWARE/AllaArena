import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseExpenseCategoryCreate, parseExpenseCategoryUpdate, parseExpenseCategoryQuery,
  parsePayableCreate, parsePayableUpdate, parsePayableCancel, parsePayableQuery,
} from '../src/validators/contaPagarValidator.js';

const categoryId = 'f1234567-abcd-4abc-8abc-123456789abc';
const input = {
  categoryId, description: ' Energia ', amount: '25.1',
  competenceDate: '2026-02-01', operationKey: 'operation_123',
};

test('contas a pagar: cadastro conserva centavos, aceita favorecido e vencimento opcionais e recusa autoridade externa', () => {
  const parsed = parsePayableCreate(input);
  assert.equal(parsed.amount, '25.10');
  assert.equal(parsed.description, 'Energia');
  assert.equal(parsed.beneficiary, null);
  assert.equal(parsed.dueDate, null);
  assert.equal(parsed.competenceDate.toISOString(), '2026-02-01T00:00:00.000Z');
  assert.equal(parsePayableCreate({ ...input, amount: '9999999999999999.99' }).amount, '9999999999999999.99');
  for (const change of [
    { amount: 25.1 }, { amount: '0.00' }, { amount: '-1.00' },
    { amount: '1.001' }, { amount: '10000000000000000.00' },
    { description: '' }, { description: 'a\0b' }, { categoryId: 'x' },
    { competenceDate: '2026-02-30' }, { operationKey: 'short' },
    { arenaId: categoryId }, { createdById: categoryId }, { occurrenceId: categoryId },
    { status: 'CANCELED' }, { paidAmount: '25.10' }, { allocations: [] },
  ]) assert.throws(() => parsePayableCreate({ ...input, ...change }));
});

test('contas a pagar: edição exige versão e cancelamento aceita motivo opcional', () => {
  const expectedUpdatedAt = '2026-02-01T00:00:00.000Z';
  assert.deepEqual(parsePayableUpdate({ expectedUpdatedAt, beneficiary: '', amount: '10.1' }),
    { expectedUpdatedAt, beneficiary: null, amount: '10.10' });
  assert.throws(() => parsePayableUpdate({ amount: '1.00' }));
  assert.throws(() => parsePayableUpdate({ expectedUpdatedAt }));
  assert.throws(() => parsePayableUpdate({ expectedUpdatedAt: '2026-02-30T00:00:00.000Z', amount: '1.00' }));
  assert.throws(() => parsePayableUpdate({ expectedUpdatedAt, operationKey: 'new-key-123' }));
  assert.deepEqual(parsePayableCancel({ cancelKey: 'cancel_123' }), { cancelKey: 'cancel_123', cancelReason: null });
  assert.equal(parsePayableCancel({ cancelKey: 'cancel_123', cancelReason: '  ' }).cancelReason, null);
  assert.throws(() => parsePayableCancel({ cancelKey: 'cancel_123', cancelReason: true }));
  assert.throws(() => parsePayableCancel({ cancelKey: 'cancel_123', actorId: categoryId }));
});

test('contas a pagar: categorias e consultas estritas', () => {
  assert.deepEqual(parseExpenseCategoryCreate({ name: ' Água ' }), { name: 'Água' });
  assert.deepEqual(parseExpenseCategoryUpdate({ active: false }), { active: false });
  assert.throws(() => parseExpenseCategoryUpdate({ active: 'false' }));
  assert.throws(() => parseExpenseCategoryUpdate({}));
  assert.throws(() => parseExpenseCategoryCreate({ name: 'Água', arenaId: categoryId }));
  assert.equal(parseExpenseCategoryQuery({ page: '2', status: 'ACTIVE' }).page, 2);
  assert.equal(parsePayableQuery({ status: 'OVERDUE' }).status, 'OVERDUE');
  assert.equal(parsePayableQuery().page, 1);
  for (const bad of [
    { page: '0' }, { page: '10001' }, { status: 'VOID' }, { search: ['a'] },
    { search: 'a'.repeat(121) }, { from: '2026-03-01', to: '2026-02-01' }, { arenaId: categoryId },
  ]) assert.throws(() => parsePayableQuery(bad));
});
