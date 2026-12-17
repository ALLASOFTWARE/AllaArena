import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/utils/security.js';

test('plataforma tem sessão separada, exige CSRF e não expõe senha', async () => {
  const origin = 'http://127.0.0.1:5173';
  const user = { id: 'p1', name: 'Plataforma', email: 'admin@example.invalid', active: true, passwordHash: await hashPassword('senha sintética longa') };
  let stored;
  const counts = new Map();
  const tx = { $queryRaw: async (_query, key) => { const count = (counts.get(key) || 0) + 1; counts.set(key, count); return [{ count }]; },
    platformSession: { create: async ({ data }) => { stored = { ...data, id: 's', user }; }, updateMany: async ({ data }) => { stored.revokedAt = data.revokedAt; } },
    auditEvent: { create: async () => {} } };
  const db = { $transaction: fn => fn(tx), platformUser: { findUnique: async () => user },
    platformSession: { findUnique: async ({ where }) => stored?.tokenHash === where.tokenHash ? stored : null },
    arena: { findMany: async () => [{ id: 'a', name: 'Arena' }] },
    auditEvent: { findMany: async ({ where }) => { assert.deepEqual(where, { platformUserId: { not: null } }); return []; } } };
  const server = createApp({ config: { corsOrigin: origin }, database: db }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(`${base}/platform/arenas`)).status, 401);
    const login = await fetch(`${base}/platform/auth/login`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: user.email, password: 'senha sintética longa' }) });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie');
    const { csrfToken } = await login.json();
    assert.match(cookie, /platform_session=/);
    assert.equal((await fetch(`${base}/clients`, { headers: { Cookie: cookie } })).status, 401);
    const me = await fetch(`${base}/platform/auth/me`, { headers: { Cookie: cookie } });
    assert.equal((await me.text()).includes('passwordHash'), false);
    const getCsrf = await fetch(`${base}/platform/auth/csrf`, { headers: { Cookie: cookie, Origin: origin } });
    assert.equal((await getCsrf.json()).csrfToken, csrfToken);
    assert.equal((await fetch(`${base}/platform/arenas`, { method: 'POST', headers: { Cookie: cookie, Origin: origin } })).status, 403);
    assert.equal((await fetch(`${base}/platform/arenas`, { headers: { Cookie: cookie } })).status, 200);
    assert.equal((await fetch(`${base}/platform/audit`, { headers: { Cookie: cookie } })).status, 200);
    assert.equal((await fetch(`${base}/platform/auth/logout`, { method: 'POST', headers: { Cookie: cookie, Origin: origin, 'X-CSRF-Token': csrfToken } })).status, 204);
    assert.equal((await fetch(`${base}/platform/arenas`, { headers: { Cookie: cookie } })).status, 401);
  } finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});
