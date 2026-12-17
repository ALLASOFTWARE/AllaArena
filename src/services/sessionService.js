import {
  randomToken,
  tokenHash,
  tokenMatches,
  verifyPassword,
} from '../utils/security.js';
import { createHmac } from 'node:crypto';

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const emailKey = email => typeof email === 'string' ? email.trim().toLowerCase() : '';
const DUMMY_HASH = '$argon2id$v=19$m=19456,t=2,p=1$XfO0k3MIKlVX0Gjh9uR72A$VayYcXk/BwMv10gkUtG1b/iWDfNkiSALvhVHdd/H3Dw';

// A sessão já é aleatória e secreta. O domínio separa este uso do próprio cookie.
export function csrfForSession(token) {
  return createHmac('sha256', token).update('alla-arena:csrf:v1').digest('base64url');
}

export async function createUserSession(db, { slug, email, password }, now = new Date()) {
  if (typeof slug !== 'string' || !emailKey(email) || typeof password !== 'string') return null;
  const arena = await db.arena.findUnique({ where: { slug }, select: { id: true, active: true } });
  const user = arena?.active ? await db.user.findUnique({
    where: { arenaId_email: { arenaId: arena.id, email: emailKey(email) } },
    include: { role: { include: { permissions: true } }, permissions: true },
  }) : null;
  const validPassword = await verifyPassword(user?.passwordHash || DUMMY_HASH, password);
  if (!arena?.active || !user?.active || !validPassword) return null;
  const token = randomToken();
  const csrf = csrfForSession(token);
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await db.$transaction(async tx => {
    await tx.userSession.create({ data: { arenaId: arena.id, userId: user.id, tokenHash: tokenHash(token), csrfHash: tokenHash(csrf), expiresAt } });
    await tx.auditEvent.create({ data: { arenaId: arena.id, userId: user.id, action: 'LOGIN', entity: 'User', entityId: user.id } });
  });
  return { token, csrf, expiresAt };
}

export async function recoverUserCsrf(db, session, token, now = new Date()) {
  const csrf = csrfForSession(token);
  const updated = await db.userSession.updateMany({
    where: { id: session.id, arenaId: session.arenaId, tokenHash: tokenHash(token), revokedAt: null, expiresAt: { gt: now } },
    data: { csrfHash: tokenHash(csrf) },
  });
  return updated.count === 1 ? csrf : null;
}

export async function resolveUserSession(db, token, now = new Date()) {
  if (typeof token !== 'string' || token.length < 40 || token.length > 100) return null;
  const session = await db.userSession.findUnique({ where: { tokenHash: tokenHash(token) }, include: { user: { include: { arena: true, role: { include: { permissions: true } }, permissions: true } } } });
  if (!session || session.revokedAt || session.expiresAt <= now || !session.user.active || !session.user.arena.active) return null;
  return session;
}

export function validCsrf(session, suppliedToken) {
  return Boolean(session && tokenMatches(suppliedToken, session.csrfHash));
}

export async function revokeUserSession(db, session, now = new Date()) {
  await db.$transaction(async tx => {
    await tx.userSession.updateMany({ where: { id: session.id, arenaId: session.arenaId, revokedAt: null }, data: { revokedAt: now } });
    await tx.auditEvent.create({ data: { arenaId: session.arenaId, userId: session.userId, action: 'LOGOUT', entity: 'UserSession', entityId: session.id } });
  });
}
