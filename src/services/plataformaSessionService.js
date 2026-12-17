import { randomToken, tokenHash, verifyPassword } from '../utils/security.js';
import { csrfForSession } from './sessionService.js';

const DUMMY_HASH = '$argon2id$v=19$m=19456,t=2,p=1$XfO0k3MIKlVX0Gjh9uR72A$VayYcXk/BwMv10gkUtG1b/iWDfNkiSALvhVHdd/H3Dw';

export async function createPlatformSession(db, { email, password }, now = new Date()) {
  const user = await db.platformUser.findUnique({ where: { email: email.trim().toLowerCase() } });
  const valid = await verifyPassword(user?.passwordHash || DUMMY_HASH, password);
  if (!user?.active || !valid) return null;
  const token = randomToken();
  const csrf = csrfForSession(token);
  const expiresAt = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  await db.$transaction(async tx => {
    await tx.platformSession.create({ data: { userId: user.id, tokenHash: tokenHash(token), csrfHash: tokenHash(csrf), expiresAt } });
    await tx.auditEvent.create({ data: { platformUserId: user.id, action: 'LOGIN', entity: 'PlatformUser', entityId: user.id } });
  });
  return { token, csrf, expiresAt };
}

export async function resolvePlatformSession(db, token, now = new Date()) {
  if (typeof token !== 'string' || token.length < 40 || token.length > 100) return null;
  const session = await db.platformSession.findUnique({ where: { tokenHash: tokenHash(token) }, include: { user: true } });
  if (!session || session.revokedAt || session.expiresAt <= now || !session.user.active) return null;
  return session;
}

export async function revokePlatformSession(db, session, now = new Date()) {
  await db.$transaction(async tx => {
    await tx.platformSession.updateMany({ where: { id: session.id, userId: session.userId, revokedAt: null }, data: { revokedAt: now } });
    await tx.auditEvent.create({ data: { platformUserId: session.userId, action: 'LOGOUT', entity: 'PlatformSession', entityId: session.id } });
  });
}
