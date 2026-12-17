import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveUserSession, validCsrf } from '../src/services/sessionService.js';
import { resolvePlatformSession } from '../src/services/plataformaSessionService.js';
import { tokenHash } from '../src/utils/security.js';

test('sessão operacional vencida, revogada, usuário ou arena inativos são recusados', async () => {
  const token = 'a'.repeat(43), now = new Date('2026-01-01T00:00:00Z');
  const valid = { expiresAt: new Date('2026-01-02T00:00:00Z'), revokedAt: null, csrfHash: tokenHash('csrf'), user: { active: true, arena: { active: true } } };
  let session = valid;
  const db = { userSession: { findUnique: async () => session } };
  assert.ok(await resolveUserSession(db, token, now));
  session = { ...valid, expiresAt: now }; assert.equal(await resolveUserSession(db, token, now), null);
  session = { ...valid, revokedAt: now }; assert.equal(await resolveUserSession(db, token, now), null);
  session = { ...valid, user: { active: false, arena: { active: true } } }; assert.equal(await resolveUserSession(db, token, now), null);
  session = { ...valid, user: { active: true, arena: { active: false } } }; assert.equal(await resolveUserSession(db, token, now), null);
  assert.equal(validCsrf(valid, 'csrf'), true);
  assert.equal(validCsrf(valid, 'outro'), false);
});

test('sessão da plataforma inativa, expirada ou revogada é recusada', async () => {
  const token = 'b'.repeat(43), now = new Date('2026-01-01T00:00:00Z');
  const valid = { expiresAt: new Date('2026-01-02T00:00:00Z'), revokedAt: null, user: { active: true } };
  let session = valid;
  const db = { platformSession: { findUnique: async () => session } };
  assert.ok(await resolvePlatformSession(db, token, now));
  session = { ...valid, expiresAt: now }; assert.equal(await resolvePlatformSession(db, token, now), null);
  session = { ...valid, revokedAt: now }; assert.equal(await resolvePlatformSession(db, token, now), null);
  session = { ...valid, user: { active: false } }; assert.equal(await resolvePlatformSession(db, token, now), null);
});
