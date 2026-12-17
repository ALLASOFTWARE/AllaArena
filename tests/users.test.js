import test from 'node:test';
import assert from 'node:assert/strict';
import { createUser, updateUserProfile } from '../src/services/usuarioService.js';
import { updateUserAccess } from '../src/services/userAccessService.js';

const roleId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const input = { name: 'Pessoa', email: 'pessoa@example.invalid', password: 'senha sintética longa', roleId };
function transaction({ subscription, count = 1 }) {
  let created = false;
  const tx = { $queryRaw: async () => [], user: {
    findUnique: async () => ({ active: true, role: { kind: 'OWNER', permissions: [{ permission: 'users.manage' }] }, permissions: [] }),
    count: async ({ where }) => { assert.equal(where.active, true); return count; },
    create: async () => { created = true; return { id: 'new' }; },
  }, role: { findUnique: async () => ({ id: roleId, kind: 'WAITER', permissions: [] }) },
  subscription: { findFirst: async () => subscription }, auditEvent: { create: async () => {} } };
  return { db: { $transaction: fn => fn(tx) }, created: () => created };
}
test('criação exige assinatura e respeita limite de usuários ativos', async () => {
  const missing = transaction({ subscription: null });
  await assert.rejects(createUser(missing.db, { arenaId: 'a', userId: 'u' }, input), /Assinatura vigente necessária/);
  const full = transaction({ subscription: { status: 'ACTIVE', version: { userLimit: 1 } } });
  await assert.rejects(createUser(full.db, { arenaId: 'a', userId: 'u' }, input), /Limite de usuários atingido/);
  assert.equal(missing.created(), false);
  assert.equal(full.created(), false);
});

test('reativação exige assinatura e respeita o limite de ativos', async () => {
  const tx = { $queryRaw: async () => [], user: {
    findUnique: async ({ where }) => where.arenaId_id.id === 'actor'
      ? { active: true, role: { kind: 'OWNER', permissions: [{ permission: 'users.manage' }] }, permissions: [] }
      : { active: false, role: { kind: 'WAITER' } },
    count: async () => 1,
  }, subscription: { findFirst: async () => ({ status: 'ACTIVE', version: { userLimit: 1 } }) } };
  await assert.rejects(updateUserAccess({ $transaction: fn => fn(tx) }, { arenaId: 'a', userId: 'actor' }, 'target', { active: true }), /Limite de usuários atingido/);
  tx.subscription.findFirst = async () => null;
  await assert.rejects(updateUserAccess({ $transaction: fn => fn(tx) }, { arenaId: 'a', userId: 'actor' }, 'target', { active: true }), /Assinatura vigente necessária/);
});

test('edição de usuário procura o alvo na arena do ator e não atualiza outra arena', async () => {
  let changed = false;
  const tx = { $queryRaw: async () => [], user: {
    findUnique: async ({ where }) => {
      assert.equal(where.arenaId_id.arenaId, 'a');
      return where.arenaId_id.id === 'actor' ? { active: true, role: { kind: 'OWNER', permissions: [{ permission: 'users.manage' }] }, permissions: [] } : null;
    }, update: async () => { changed = true; },
  } };
  const result = await updateUserProfile({ $transaction: fn => fn(tx) }, { arenaId: 'a', userId: 'actor' }, 'other', { name: 'Nome' });
  assert.equal(result, null);
  assert.equal(changed, false);
});
