import test from 'node:test';
import assert from 'node:assert/strict';
import { assignSubscription, changeSubscriptionStatus } from '../src/services/assinaturaService.js';

const arena = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const version = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
test('assinatura é criada na arena correta e auditada em transação', async () => {
  let created, event;
  const tx = { $queryRaw: async () => [], platformUser: { findUnique: async () => ({ active: true }) },
    arena: { findUnique: async () => ({ id: arena }) }, saasPlanVersion: { findUnique: async () => ({ plan: { active: true } }) },
    subscription: { findFirst: async () => null, create: async ({ data }) => { created = data; return { id, ...data }; } },
    auditEvent: { create: async ({ data }) => { event = data; } } };
  await assignSubscription({ $transaction: fn => fn(tx) }, 'admin', arena, { versionId: version, status: 'TRIAL', dueDate: '2026-12-31' });
  assert.equal(created.arenaId, arena);
  assert.equal(created.dueDate.toISOString(), '2026-12-31T00:00:00.000Z');
  assert.equal(event.action, 'SUBSCRIPTION_CREATED_TRIAL');
});

test('alteração de situação não encontra assinatura de outra arena', async () => {
  let update = false;
  const tx = { $queryRaw: async () => [], platformUser: { findUnique: async () => ({ active: true }) },
    subscription: { findFirst: async ({ where }) => { assert.equal(where.arenaId, arena); return null; }, update: async () => { update = true; } } };
  assert.equal(await changeSubscriptionStatus({ $transaction: fn => fn(tx) }, 'admin', arena, id, 'SUSPENDED'), null);
  assert.equal(update, false);
});
