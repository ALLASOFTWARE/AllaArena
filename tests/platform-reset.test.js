import test from 'node:test';
import assert from 'node:assert/strict';
import { requestPlatformReset, consumePlatformReset, changePlatformPassword } from '../src/services/plataformaPasswordService.js';
import { tokenHash, hashPassword } from '../src/utils/security.js';

test('recuperação da plataforma armazena digest, usa token uma vez e revoga sessões', async () => {
  let saved, token, used = false;
  const events = [];
  const tx = { platformPasswordReset: {
    create: async ({ data }) => { saved = data; },
    findUnique: async ({ where }) => where.tokenHash === saved.tokenHash ? { id: 'r', userId: 'p', usedAt: used ? new Date() : null, expiresAt: new Date('2100-01-01'), user: { active: true } } : null,
    updateMany: async ({ where }) => { if (where.id) { if (used) return { count: 0 }; used = true; return { count: 1 }; } return { count: 0 }; },
  }, platformUser: { update: async () => events.push('password') }, platformSession: { updateMany: async () => events.push('sessions') }, auditEvent: { create: async () => events.push('audit') } };
  const db = { $transaction: fn => fn(tx), platformUser: { findUnique: async () => ({ id: 'p', email: 'p@example.invalid', active: true }) } };
  await requestPlatformReset(db, 'p@example.invalid', async value => { token = value.token; assert.equal(value.platform, true); });
  assert.equal(saved.tokenHash, tokenHash(token));
  assert.equal(await consumePlatformReset(db, token, 'senha sintética longa'), true);
  assert.equal(await consumePlatformReset(db, token, 'senha sintética longa'), false);
  assert.deepEqual(events, ['audit', 'password', 'sessions', 'audit']);
});

test('troca de senha da plataforma revoga sessões e tokens', async () => {
  const passwordHash = await hashPassword('senha sintética antiga');
  const events = [];
  const tx = { platformUser: { updateMany: async () => { events.push('password'); return { count: 1 }; } },
    platformSession: { updateMany: async () => events.push('sessions') }, platformPasswordReset: { updateMany: async () => events.push('resets') }, auditEvent: { create: async () => events.push('audit') } };
  const session = { userId: 'p', user: { passwordHash } }, db = { $transaction: fn => fn(tx) };
  assert.equal(await changePlatformPassword(db, session, 'senha incorreta', 'senha sintética nova'), false);
  assert.equal(await changePlatformPassword(db, session, 'senha sintética antiga', 'senha sintética nova'), true);
  assert.deepEqual(events, ['password', 'sessions', 'resets', 'audit']);
});
