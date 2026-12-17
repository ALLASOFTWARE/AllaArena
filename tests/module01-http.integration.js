import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { loadConfig } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { hashPassword } from '../src/utils/security.js';

const ROLLBACK = new Error('rollback sintético');
test('HTTP e PostgreSQL negam acesso cruzado e exigem CSRF', async () => {
  const config = loadConfig({ ...process.env, NODE_ENV: 'test' });
  const { PrismaClient } = await import('@prisma/client');
  const { PrismaPg } = await import('@prisma/adapter-pg');
  const realDb = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) });
  try {
    await assert.rejects(realDb.$transaction(async tx => {
      const db = { $transaction: fn => fn(tx), arena: tx.arena, user: tx.user, userSession: tx.userSession, client: tx.client, auditEvent: tx.auditEvent };
      const suffix = randomUUID();
      const platform = await tx.platformUser.create({ data: { name: 'Teste', email: `${suffix}@example.invalid`, passwordHash: 'fictício' } });
      const makeArena = n => createArena(db, platform.id, { name: `Arena ${n}`, slug: `http-${n}-${suffix}`, ownerName: 'Proprietário', ownerEmail: `${n}-${suffix}@example.invalid`, ownerPassword: 'senha sintética longa' });
      const a = await makeArena('a'), b = await makeArena('b');
      const waiterRole = await tx.role.findUnique({ where: { arenaId_kind: { arenaId: a.arena.id, kind: 'WAITER' } } });
      const waiter = await tx.user.create({ data: { arenaId: a.arena.id, roleId: waiterRole.id, name: 'Garçom', email: `waiter-${suffix}@example.invalid`, passwordHash: await hashPassword('senha sintética longa') } });
      const server = createApp({ config, database: db, logger: { error() {} } }).listen(0, '127.0.0.1');
      await once(server, 'listening');
      const base = `http://127.0.0.1:${server.address().port}`;
      async function login(arena) {
        const result = await fetch(`${base}/auth/login`, { method: 'POST', headers: { Origin: config.corsOrigin, 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: arena.arena.slug, email: arena.owner.email, password: 'senha sintética longa' }) });
        assert.equal(result.status, 200);
        return { cookie: result.headers.get('set-cookie'), csrf: (await result.json()).csrfToken };
      }
      try {
        const first = await login(a), second = await login(b), limited = await login({ arena: a.arena, owner: waiter });
        assert.equal((await fetch(`${base}/arena-admin/users`, { headers: { Cookie: limited.cookie } })).status, 403);
        assert.equal((await fetch(`${base}/clients`, { headers: { Cookie: limited.cookie } })).status, 403);
        assert.equal((await fetch(`${base}/platform/arenas`, { headers: { Cookie: first.cookie } })).status, 401);
        const changePermission = async allowed => fetch(`${base}/arena-admin/users/${waiter.id}/permissions`, { method: 'PUT',
          headers: { Cookie: first.cookie, Origin: config.corsOrigin, 'Content-Type': 'application/json', 'X-CSRF-Token': first.csrf },
          body: JSON.stringify({ permissions: [{ permission: 'clients.read', allowed }] }) });
        assert.equal((await changePermission(true)).status, 204);
        assert.equal((await fetch(`${base}/clients`, { headers: { Cookie: limited.cookie } })).status, 401);
        const granted = await login({ arena: a.arena, owner: waiter });
        assert.equal((await fetch(`${base}/clients`, { headers: { Cookie: granted.cookie } })).status, 200);
        assert.equal((await changePermission(false)).status, 204);
        assert.equal((await fetch(`${base}/clients`, { headers: { Cookie: granted.cookie } })).status, 401);
        const denied = await login({ arena: a.arena, owner: waiter });
        assert.equal((await fetch(`${base}/clients`, { headers: { Cookie: denied.cookie } })).status, 403);
        const headers = { Cookie: first.cookie, Origin: config.corsOrigin, 'Content-Type': 'application/json' };
        assert.equal((await fetch(`${base}/clients`, { method: 'POST', headers, body: JSON.stringify({ name: 'Sintético' }) })).status, 403);
        const created = await fetch(`${base}/clients`, { method: 'POST', headers: { ...headers, 'X-CSRF-Token': first.csrf }, body: JSON.stringify({ name: 'Sintético', arenaId: b.arena.id }) });
        assert.equal(created.status, 201);
        const client = (await created.json()).client;
        assert.equal(client.arenaId, a.arena.id);
        const searchFirst = await fetch(`${base}/clients?search=sint%C3%A9tico`, { headers: { Cookie: first.cookie } });
        assert.equal((await searchFirst.json()).clients.length, 1);
        const searchSecond = await fetch(`${base}/clients?search=sint%C3%A9tico`, { headers: { Cookie: second.cookie } });
        assert.equal((await searchSecond.json()).clients.length, 0);
        const usersSecond = await fetch(`${base}/arena-admin/users`, { headers: { Cookie: second.cookie } });
        assert.equal(usersSecond.status, 200);
        assert.equal((await usersSecond.json()).users.some(user => user.id === a.owner.id), false);
        assert.equal((await fetch(`${base}/arena-admin/users/${a.owner.id}/permissions`, { headers: { Cookie: second.cookie } })).status, 404);
        assert.equal((await fetch(`${base}/arena-admin/users/${a.owner.id}/access`, { method: 'PATCH', headers: { Cookie: second.cookie, Origin: config.corsOrigin, 'Content-Type': 'application/json', 'X-CSRF-Token': second.csrf }, body: JSON.stringify({ active: false }) })).status, 404);
        const auditSecond = await fetch(`${base}/arena-admin/audit?entity=Client`, { headers: { Cookie: second.cookie } });
        assert.equal(auditSecond.status, 200);
        assert.equal((await auditSecond.json()).events.some(event => event.entityId === client.id), false);
        assert.equal((await fetch(`${base}/clients/${client.id}`, { headers: { Cookie: second.cookie } })).status, 404);
        assert.equal((await fetch(`${base}/clients/${client.id}`, { method: 'PATCH', headers: { Cookie: second.cookie, Origin: config.corsOrigin, 'Content-Type': 'application/json', 'X-CSRF-Token': second.csrf }, body: JSON.stringify({ name: 'Cruzado' }) })).status, 404);
        assert.equal(await tx.auditEvent.count({ where: { arenaId: a.arena.id, entity: 'Client', entityId: client.id } }), 1);
      } finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
      throw ROLLBACK;
    }, { timeout: 20000 }), error => error === ROLLBACK);
  } finally { await realDb.$disconnect(); }
});
