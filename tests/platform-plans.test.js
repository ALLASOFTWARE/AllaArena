import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlan, updatePlan } from '../src/services/planoService.js';

test('plano preserva valor decimal textual e audita na mesma transação', async () => {
  let data, event;
  const tx = { platformUser: { findUnique: async () => ({ active: true }) },
    saasPlan: { create: async arg => { data = arg.data; return { id: 'p', ...arg.data }; } },
    auditEvent: { create: async arg => { event = arg.data; } } };
  await createPlan({ $transaction: fn => fn(tx) }, 'admin', { name: ' Básico ', amount: '123.45', trialDays: 7, toleranceDays: 2, userLimit: 5, courtLimit: 2 });
  assert.equal(data.name, 'Básico');
  assert.equal(data.versions.create.amount, '123.45');
  assert.equal(event.platformUserId, 'admin');
  assert.equal(event.entityId, 'p');
});

test('plano rejeita valores decimais em ponto flutuante', async () => {
  await assert.rejects(createPlan({}, 'admin', { name: 'Plano', amount: 5.1, trialDays: 0, toleranceDays: 0, userLimit: 1, courtLimit: 0 }), /Dados inválidos/);
});

test('inativação de plano preserva versões e é auditada', async () => {
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  let update, audit;
  const tx = { platformUser: { findUnique: async () => ({ active: true }) }, saasPlan: {
    findUnique: async () => ({ id }), update: async args => { update = args.data; return { id, ...args.data }; },
  }, auditEvent: { create: async ({ data }) => { audit = data; } } };
  await updatePlan({ $transaction: fn => fn(tx) }, 'admin', id, { active: false });
  assert.deepEqual(update, { active: false });
  assert.equal(audit.entityId, id);
});
