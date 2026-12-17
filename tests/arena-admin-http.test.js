import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import {
  csrfForSession,
} from '../src/services/sessionService.js';

import {
  tokenHash,
} from '../src/utils/security.js';

test('auditoria e usuários consultam apenas a arena autorizada', async () => {
  const token = 'x'.repeat(43);
  const user = { active: true, arena: { active: true }, role: { permissions: [{ permission: 'audit.read' }, { permission: 'users.read' }] }, permissions: [] };
  const db = { userSession: { findUnique: async () => ({ user, arenaId: 'arena-a', userId: 'u', expiresAt: new Date('2100-01-01') }) },
    user: { findMany: async ({ where, select }) => { assert.deepEqual(where, { arenaId: 'arena-a' }); assert.equal(select.passwordHash, undefined); return []; } },
    auditEvent: { findMany: async ({ where }) => { assert.deepEqual(where, { arenaId: 'arena-a' }); return []; } } };
  const server = createApp({ config: { corsOrigin: 'http://127.0.0.1:5173' }, database: db }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`, headers = { Cookie: `arena_session=${token}` };
  try {
    assert.equal((await fetch(`${base}/arena-admin/users?arenaId=arena-b`, { headers })).status, 200);
    assert.equal((await fetch(`${base}/arena-admin/audit?arenaId=arena-b`, { headers })).status, 200);
    user.permissions = [{ permission: 'audit.read', allowed: false }];
    assert.equal((await fetch(`${base}/arena-admin/audit`, { headers })).status, 403);
  } finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});


test(
  'variações de URL não contornam permissões administrativas',
  async () => {
    const token = 'x'.repeat(43);
    const csrf = csrfForSession(token);
    const origin = 'http://127.0.0.1:5173';

    let protectedCalls = 0;

    const user = {
      active: true,

      arena: {
        active: true,
      },

      role: {
        permissions: [
          { permission: 'users.read' },
          { permission: 'users.manage' },
        ],
      },

      permissions: [],
    };

    const db = {
      userSession: {
        findUnique: async () => ({
          user,
          arenaId: 'arena-a',
          userId: 'u',
          csrfHash: tokenHash(csrf),
          expiresAt: new Date('2100-01-01'),
        }),
      },

      user: {
        findMany: async () => [],
      },

      arena: {
        findUnique: async () => {
          protectedCalls++;
          return null;
        },
      },

      auditEvent: {
        findMany: async () => {
          protectedCalls++;
          return [];
        },
      },

      $transaction: async () => {
        protectedCalls++;
        throw new Error(
          'Operação protegida executada indevidamente'
        );
      },
    };

    const server = createApp({
      config: {
        corsOrigin: origin,
      },
      database: db,
    }).listen(0, '127.0.0.1');

    await once(server, 'listening');

    const base =
      `http://127.0.0.1:${server.address().port}`;

    const headers = {
      Cookie: `arena_session=${token}`,
      Origin: origin,
      'X-CSRF-Token': csrf,
      'Content-Type': 'application/json',
    };

    try {
      const allowed = await fetch(
        `${base}/arena-admin/users`,
        { headers }
      );

      assert.equal(allowed.status, 200);

      const arenaPaths = [
        '/arena',
        '/Arena',
        '/ARENA',
        '/arena/',
        '/Arena/',
      ];

      for (const path of arenaPaths) {
        const read = await fetch(
          `${base}/arena-admin${path}`,
          { headers }
        );

        assert.equal(
          read.status,
          403,
          `Leitura indevida: ${path}`
        );

        const update = await fetch(
          `${base}/arena-admin${path}`,
          {
            method: 'PATCH',
            headers,
            body: JSON.stringify({
              name: 'Alteração não autorizada',
            }),
          }
        );

        assert.equal(
          update.status,
          403,
          `Alteração indevida: ${path}`
        );
      }

      const auditPaths = [
        '/audit',
        '/Audit',
        '/AUDIT',
        '/audit/',
        '/Audit/',
      ];

      for (const path of auditPaths) {
        const response = await fetch(
          `${base}/arena-admin${path}`,
          { headers }
        );

        assert.equal(
          response.status,
          403,
          `Auditoria indevida: ${path}`
        );
      }

      assert.equal(protectedCalls, 0);
    } finally {
      await new Promise(
        (resolve, reject) => {
          server.close((error) =>
            error ? reject(error) : resolve()
          );
        }
      );
    }
  }
);
