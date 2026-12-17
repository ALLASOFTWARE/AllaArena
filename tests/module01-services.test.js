import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient, getClient, updateClient } from '../src/services/clienteService.js';
import { createUserSession, resolveUserSession, revokeUserSession, validCsrf } from '../src/services/sessionService.js';
import { hashPassword, tokenHash } from '../src/utils/security.js';

test('cliente é criado e auditado na arena autenticada; telefone repetido alerta', async () => {
  const events = [];
  const db = { $transaction: async fn => fn({
    client: { count: async ({ where }) => { assert.equal(where.arenaId, 'arena-a'); return 1; }, create: async ({ data }) => ({ id: 'c1', ...data }) },
    auditEvent: { create: async ({ data }) => events.push(data) },
  }) };
  const result = await createClient(db, { arenaId: 'arena-a', userId: 'u1' }, { name: ' Jo ', cpf: '529.982.247-25', phone: '(11) 98765-4321', arenaId: 'arena-b' });
  assert.equal(result.client.arenaId, 'arena-a');
  assert.equal(result.possibleDuplicate, true);
  assert.equal(events[0].arenaId, 'arena-a');
  const found = await getClient({ client: { findFirst: async ({ where }) => where } }, { arenaId: 'arena-a' }, 'c1');
  assert.equal(found.arenaId, 'arena-a');
});

test('edição de cliente mantém campos, escopo e auditoria sem aceitar arena externa', async () => {
  let saved, audit;
  const tx = { $queryRaw: async () => [], client: {
    findUnique: async ({ where }) => { assert.equal(where.arenaId_id.arenaId, 'a'); return { name: 'Nome', cpf: null, phone: null, birthDate: null, notes: null, creditLimit: null }; },
    update: async ({ where, data }) => { saved = { where, data }; return { id: 'c', ...data }; },
  }, auditEvent: { create: async ({ data }) => { audit = data; } } };
  const db = { $transaction: fn => fn(tx) }, actor = { arenaId: 'a', userId: 'u' };
  await updateClient(db, actor, 'c', { active: false });
  assert.equal(saved.data.name, 'Nome');
  assert.equal(saved.data.active, false);
  assert.equal(saved.where.arenaId_id.arenaId, 'a');
  assert.equal(audit.arenaId, 'a');
  await assert.rejects(updateClient(db, actor, 'c', { arenaId: 'outra' }), /Dados inválidos/);
});

test('sessão é protegida, vinculada à arena e revogável', async () => {
  const passwordHash = await hashPassword('senha fictícia longa');
  const stored = {};
  const db = {
    arena: { findUnique: async () => ({ id: 'arena-a', active: true }) },
    user: { findUnique: async () => ({ id: 'user-a', active: true, passwordHash }) },
    userSession: { findUnique: async ({ where }) => where.tokenHash === stored.session?.tokenHash ? { ...stored.session, id: 's1', user: { active: true, arena: { active: true } } } : null },
    $transaction: async fn => fn({ userSession: { create: async ({ data }) => { stored.session = data; }, updateMany: async ({ data }) => { stored.session.revokedAt = data.revokedAt; } }, auditEvent: { create: async () => {} } }),
  };
  const issued = await createUserSession(db, { slug: 'arena', email: 'A@EXAMPLE.COM', password: 'senha fictícia longa' });
  assert.notEqual(stored.session.tokenHash, issued.token);
  const session = await resolveUserSession(db, issued.token);
  assert.equal(session.arenaId, 'arena-a');
  assert.equal(validCsrf(session, issued.csrf), true);
  assert.equal(validCsrf(session, 'outro'), false);
  await revokeUserSession(db, session);
  assert.equal(await resolveUserSession(db, issued.token), null);
  assert.equal(tokenHash(issued.csrf), stored.session.csrfHash);
});

test('redefinição de senha consome token uma vez e revoga sessões', async () => {
  const { consumeUserPasswordReset } = await import('../src/services/passwordService.js');
  const { randomToken } = await import('../src/utils/security.js');
  const token = randomToken();
  let used = false;
  const events = [];
  const tx = {
    userPasswordReset: {
      findUnique: async ({ where }) => where.tokenHash === tokenHash(token) ? { id: 'reset', arenaId: 'arena-a', userId: 'u1', user: { active: true }, usedAt: used ? new Date() : null, expiresAt: new Date('2100-01-01') } : null,
      updateMany: async ({ where }) => { if (where.id) { if (used) return { count: 0 }; used = true; return { count: 1 }; } return { count: 0 }; },
    },
    user: { update: async ({ where }) => events.push(['password', where.arenaId_id.arenaId]) },
    userSession: { updateMany: async ({ where }) => events.push(['revoke', where.arenaId]) },
    auditEvent: { create: async ({ data }) => events.push(['audit', data.arenaId]) },
  };
  const db = { $transaction: fn => fn(tx) };
  assert.equal(await consumeUserPasswordReset(db, token, 'outra senha fictícia'), true);
  assert.equal(await consumeUserPasswordReset(db, token, 'outra senha fictícia'), false);
  assert.deepEqual(events, [['password', 'arena-a'], ['revoke', 'arena-a'], ['audit', 'arena-a']]);
});

test('alteração do próprio acesso é recusada antes de tocar o banco', async () => {
  const { updateUserAccess } = await import('../src/services/userAccessService.js');
  let called = false;
  const db = { $transaction: () => { called = true; } };
  await assert.rejects(updateUserAccess(db, { arenaId: 'arena-a', userId: 'u1' }, 'u1', { roleId: 'admin' }));
  assert.equal(called, false);
});

test('permissões individuais não podem conceder privilégio ausente do ator', async () => {
  const { updateUserPermissions } = await import('../src/services/userAccessService.js');
  let changed = false;
  const tx = { $queryRaw: async () => [], user: { findUnique: async ({ where }) => where.arenaId_id.id === 'actor'
    ? { active: true, role: { kind: 'ADMIN', permissions: [{ permission: 'users.manage' }] }, permissions: [] }
    : { role: { kind: 'WAITER' } } }, userPermission: { upsert: async () => { changed = true; } } };
  await assert.rejects(updateUserPermissions({ $transaction: fn => fn(tx) }, { arenaId: 'a', userId: 'actor' }, 'target', [{ permission: 'audit.read', allowed: true }]), /Acesso negado/);
  assert.equal(changed, false);
});

test('usuário não altera as permissões do próprio perfil', async () => {
  const { updateRolePermissions } = await import('../src/services/userAccessService.js');
  let changed = false;
  const tx = { $queryRaw: async () => [], user: { findUnique: async () => ({ active: true, roleId: 'role', role: { kind: 'OWNER', permissions: [{ permission: 'users.manage' }] }, permissions: [] }) },
    role: { findUnique: async () => ({ id: 'role', kind: 'OWNER' }) }, rolePermission: { deleteMany: async () => { changed = true; } } };
  await assert.rejects(updateRolePermissions({ $transaction: fn => fn(tx) }, { arenaId: 'a', userId: 'actor' }, 'role', ['users.manage']), /Acesso negado/);
  assert.equal(changed, false);
});

test('pedido de recuperação guarda somente digest e entrega token ao adaptador', async () => {
  const { requestUserPasswordReset } = await import('../src/services/passwordService.js');
  let saved, delivered, audited = false;
  const tx = { userPasswordReset: { create: async ({ data }) => { saved = data; } }, auditEvent: { create: async () => { audited = true; } } };
  const db = { arena: { findUnique: async () => ({ id: 'a', active: true }) },
    user: { findUnique: async () => ({ id: 'u', email: 'a@example.invalid', active: true }) }, $transaction: fn => fn(tx) };
  const now = new Date('2026-01-01T00:00:00Z');
  await requestUserPasswordReset(db, { slug: 'arena', email: 'A@EXAMPLE.INVALID' }, async value => { delivered = value; }, now);
  assert.equal(saved.tokenHash, tokenHash(delivered.token));
  assert.notEqual(saved.tokenHash, delivered.token);
  assert.equal(saved.expiresAt.toISOString(), '2026-01-01T00:30:00.000Z');
  assert.equal(audited, true);
  assert.equal(delivered.email, 'a@example.invalid');
});

test('troca de senha exige senha anterior e revoga sessões na mesma transação', async () => {
  const { changeUserPassword } = await import('../src/services/passwordService.js');
  const previousHash = await hashPassword('senha anterior segura');
  const events = [];
  const tx = { user: { updateMany: async ({ where, data }) => { assert.equal(where.passwordHash, previousHash); assert.notEqual(data.passwordHash, previousHash); events.push('password'); return { count: 1 }; } },
    userSession: { updateMany: async () => events.push('sessions') }, userPasswordReset: { updateMany: async () => events.push('reset') }, auditEvent: { create: async () => events.push('audit') } };
  const db = { $transaction: fn => fn(tx) }, session = { arenaId: 'a', userId: 'u', user: { passwordHash: previousHash } };
  assert.equal(await changeUserPassword(db, session, 'senha errada', 'nova senha de teste'), false);
  assert.equal(await changeUserPassword(db, session, 'senha anterior segura', 'nova senha de teste'), true);
  assert.deepEqual(events, ['password', 'sessions', 'reset', 'audit']);
});
