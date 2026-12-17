import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/utils/security.js';

const origin = 'http://127.0.0.1:5173';
function throttleStub() {
  const counts = new Map();
  return async (_query, key) => {
    const count = (counts.get(key) || 0) + 1;
    counts.set(key, count);
    return [{ count }];
  };
}
test('sessão HTTP exige origem e CSRF, não expõe hash e revoga logout', async () => {
  const passwordHash = await hashPassword('senha fictícia longa');
  let stored;
  const user = { id: 'u1', name: 'Pessoa', active: true, passwordHash,
    arena: { id: 'a1', name: 'Arena', active: true },
    role: { kind: 'OWNER', permissions: [{ permission: 'clients.read' }, { permission: 'users.manage' }] },
    permissions: [{ permission: 'users.manage', allowed: false }] };
  const tx = { $queryRaw: throttleStub(), userSession: {
    create: async ({ data }) => { stored = { ...data, id: 's1', user }; },
    updateMany: async ({ data }) => { stored.revokedAt = data.revokedAt; },
  }, auditEvent: { create: async () => {} } };
  const db = { arena: { findUnique: async () => ({ id: 'a1', active: true }) },
    user: { findUnique: async () => user },
    userSession: { findUnique: async ({ where }) => stored?.tokenHash === where.tokenHash ? stored : null,
      updateMany: async ({ where, data }) => {
        if (!stored || stored.revokedAt || stored.id !== where.id || stored.tokenHash !== where.tokenHash) return { count: 0 };
        Object.assign(stored, data); return { count: 1 };
      } },
    $transaction: fn => fn(tx) };
  const server = createApp({ config: { corsOrigin: origin }, database: db }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, headers = {}) => fetch(`${url}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  try {
    assert.equal((await post('/auth/login', { slug: 'arena', email: 'a@example.invalid', password: 'senha fictícia longa' })).status, 403);
    const login = await post('/auth/login', { slug: 'arena', email: 'a@example.invalid', password: 'senha fictícia longa' }, { Origin: origin });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
    const { csrfToken } = await login.json();
    assert.equal((await fetch(`${url}/auth/csrf`, { headers: { Cookie: cookie } })).status, 403);
    const recovered = await fetch(`${url}/auth/csrf`, { headers: { Cookie: cookie, Origin: origin } });
    assert.equal(recovered.status, 200);
    assert.equal((await recovered.json()).csrfToken, csrfToken);
    const me = await fetch(`${url}/auth/me`, { headers: { Cookie: cookie } });
    assert.equal(me.status, 200);
    const response = await me.json();
    assert.deepEqual(response.permissions, ['clients.read']);
    assert.equal(JSON.stringify(response).includes('passwordHash'), false);
    assert.equal((await post('/auth/logout', {}, { Cookie: cookie, Origin: origin })).status, 403);
    assert.equal((await post('/auth/logout', {}, { Cookie: cookie, Origin: origin, 'X-CSRF-Token': csrfToken })).status, 204);
    assert.equal((await fetch(`${url}/auth/me`, { headers: { Cookie: cookie } })).status, 401);
    assert.equal((await fetch(`${url}/auth/csrf`, { headers: { Cookie: cookie, Origin: origin } })).status, 401);
  } finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});

test('limite de tentativas impede novas verificações após dez falhas', async () => {
  let lookups = 0;
  const tx = { $queryRaw: throttleStub() };
  const db = { arena: { findUnique: async () => { lookups++; return null; } }, $transaction: fn => fn(tx) };
  const server = createApp({ config: { corsOrigin: origin }, database: db }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/auth/login`;
  try {
    for (let i = 0; i < 11; i++) {
      const response = await fetch(url, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: 'ausente', email: 'a@example.invalid', password: 'senha incorreta' }) });
      assert.equal(response.status, i < 10 ? 401 : 429);
    }
    assert.equal(lookups, 10);
  } finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});

test('recuperação responde igualmente para conta existente e inexistente', async () => {
  const sent = [];
  let delivered;
  const delivery = new Promise(resolve => { delivered = resolve; });
  const tx = { $queryRaw: throttleStub(), userPasswordReset: { create: async () => {} }, auditEvent: { create: async () => {} } };
  const db = { $transaction: fn => fn(tx), arena: { findUnique: async () => ({ id: 'a1', active: true }) },
    user: { findUnique: async ({ where }) => where.arenaId_email.email === 'existe@example.invalid' ? { id: 'u', email: 'existe@example.invalid', active: true } : null } };
  const server = createApp({ config: { corsOrigin: origin }, database: db, deliverReset: async value => { sent.push(value); delivered(); } }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/auth/password/forgot`;
  try {
    const responses = [];
    for (const email of ['existe@example.invalid', 'ausente@example.invalid']) {
      const response = await fetch(url, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: 'arena', email }) });
      responses.push([response.status, await response.json()]);
    }
    assert.deepEqual(responses[0], responses[1]);
    await delivery;
    assert.equal(sent.length, 1);
    assert.equal(JSON.stringify(responses).includes(sent[0].token), false);
  } finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});
