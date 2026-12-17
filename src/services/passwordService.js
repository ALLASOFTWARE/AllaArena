import { hashPassword, tokenHash, randomToken, verifyPassword } from '../utils/security.js';

export async function requestUserPasswordReset(db, { slug, email }, deliver, now = new Date()) {
  const arena = await db.arena.findUnique({ where: { slug }, select: { id: true, active: true } });
  if (!arena?.active) return;
  const user = await db.user.findUnique({ where: { arenaId_email: { arenaId: arena.id, email: email.trim().toLowerCase() } },
    select: { id: true, email: true, active: true } });
  if (!user?.active) return;
  const token = randomToken();
  const expiresAt = new Date(now.getTime() + 30 * 60 * 1000);
  await db.$transaction(async tx => {
    await tx.userPasswordReset.create({ data: { arenaId: arena.id, userId: user.id, tokenHash: tokenHash(token), expiresAt } });
    await tx.auditEvent.create({ data: { arenaId: arena.id, userId: user.id, action: 'PASSWORD_RESET_REQUEST', entity: 'User', entityId: user.id } });
  });
  await deliver({ email: user.email, token });
}

export async function consumeUserPasswordReset(db, token, newPassword, now = new Date()) {
  if (typeof token !== 'string' || token.length < 40 || token.length > 100) return false;
  const passwordHash = await hashPassword(newPassword);
  return db.$transaction(async tx => {
    const reset = await tx.userPasswordReset.findUnique({ where: { tokenHash: tokenHash(token) }, include: { user: true } });
    if (!reset || !reset.user.active || reset.usedAt || reset.expiresAt <= now) return false;
    const consumed = await tx.userPasswordReset.updateMany({ where: { id: reset.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (consumed.count !== 1) return false;
    await tx.user.update({ where: { arenaId_id: { arenaId: reset.arenaId, id: reset.userId } }, data: { passwordHash } });
    await tx.userSession.updateMany({ where: { arenaId: reset.arenaId, userId: reset.userId, revokedAt: null }, data: { revokedAt: now } });
    await tx.userPasswordReset.updateMany({ where: { arenaId: reset.arenaId, userId: reset.userId, usedAt: null }, data: { usedAt: now } });
    await tx.auditEvent.create({ data: { arenaId: reset.arenaId, userId: reset.userId, action: 'PASSWORD_RESET', entity: 'User', entityId: reset.userId } });
    return true;
  });
}

export async function changeUserPassword(db, session, currentPassword, newPassword) {
  if (typeof currentPassword !== 'string' || !await verifyPassword(session.user.passwordHash, currentPassword)) return false;
  const passwordHash = await hashPassword(newPassword);
  return db.$transaction(async tx => {
    const result = await tx.user.updateMany({ where: { id: session.userId, arenaId: session.arenaId, active: true, passwordHash: session.user.passwordHash }, data: { passwordHash } });
    if (result.count !== 1) return false;
    await tx.userSession.updateMany({ where: { arenaId: session.arenaId, userId: session.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.userPasswordReset.updateMany({ where: { arenaId: session.arenaId, userId: session.userId, usedAt: null }, data: { usedAt: new Date() } });
    await tx.auditEvent.create({ data: { arenaId: session.arenaId, userId: session.userId, action: 'PASSWORD_CHANGE', entity: 'User', entityId: session.userId } });
    return true;
  });
}
