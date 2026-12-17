import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { tokenHash } from '../src/utils/security.js';

test('clientes usam arena da sessão, recusam outra arena e exigem permissão e CSRF', async () => {
  const origin = 'http://127.0.0.1:5173';
  const token = 'x'.repeat(43), csrf = 'y'.repeat(43), clientId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const user = { active: true, arena: { active: true }, role: { permissions: [{ permission: 'clients.read' }, { permission: 'clients.write' }] }, permissions: [] };
  const session = { id: 's', arenaId: 'arena-a', userId: 'user-a', expiresAt: new Date('2100-01-01'), csrfHash: tokenHash(csrf), user };
  let query;
  const db = { userSession: { findUnique: async () => session }, client: { findFirst: async ({ where }) => { query = where; return null; } } };
  const server = createApp({ config: { corsOrigin: origin }, database: db }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`, headers = { Cookie: `arena_session=${token}`, Origin: origin };
  try {
    const response = await fetch(`${base}/clients/${clientId}?arenaId=arena-b`, { headers });
    assert.equal(response.status, 404);
    assert.deepEqual(query, { id: clientId, arenaId: 'arena-a' });
    assert.equal((await fetch(`${base}/clients`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}' })).status, 403);
    user.permissions = [{ permission: 'clients.read', allowed: false }];
    assert.equal((await fetch(`${base}/clients/${clientId}`, { headers })).status, 403);
  } finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});
