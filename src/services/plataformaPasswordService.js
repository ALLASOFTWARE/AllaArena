import { randomToken, tokenHash, hashPassword, verifyPassword } from '../utils/security.js';

export async function requestPlatformReset(db, email, deliver, now = new Date()) {
  const user = await db.platformUser.findUnique({ where: { email: email.trim().toLowerCase() }, select: { id: true, email: true, active: true } });
  if (!user?.active) return;
  const token = randomToken();
  await db.$transaction(async tx => {
    await tx.platformPasswordReset.create({ data: { userId: user.id, tokenHash: tokenHash(token), expiresAt: new Date(now.getTime() + 30 * 60 * 1000) } });
    await tx.auditEvent.create({ data: { platformUserId: user.id, action: 'PASSWORD_RESET_REQUEST', entity: 'PlatformUser', entityId: user.id } });
  });
  await deliver({ email: user.email, token, platform: true });
}

export async function consumePlatformReset(db, token, password, now = new Date()) {
  if (typeof token !== 'string' || token.length < 40 || token.length > 100) return false;
  const passwordHash = await hashPassword(password);
  return db.$transaction(async tx => {
    const reset = await tx.platformPasswordReset.findUnique({ where: { tokenHash: tokenHash(token) }, include: { user: true } });
    if (!reset || !reset.user.active || reset.usedAt || reset.expiresAt <= now) return false;
    const consumed = await tx.platformPasswordReset.updateMany({ where: { id: reset.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (consumed.count !== 1) return false;
    await tx.platformUser.update({ where: { id: reset.userId }, data: { passwordHash } });
    await tx.platformSession.updateMany({ where: { userId: reset.userId, revokedAt: null }, data: { revokedAt: now } });
    await tx.platformPasswordReset.updateMany({ where: { userId: reset.userId, usedAt: null }, data: { usedAt: now } });
    await tx.auditEvent.create({ data: { platformUserId: reset.userId, action: 'PASSWORD_RESET', entity: 'PlatformUser', entityId: reset.userId } });
    return true;
  });
}

export async function changePlatformPassword(db, session, currentPassword, newPassword) {
  if (typeof currentPassword !== 'string' || !await verifyPassword(session.user.passwordHash, currentPassword)) return false;
  const passwordHash = await hashPassword(newPassword);
  return db.$transaction(async tx => {
    const updated = await tx.platformUser.updateMany({ where: { id: session.userId, active: true, passwordHash: session.user.passwordHash }, data: { passwordHash } });
    if (updated.count !== 1) return false;
    const now = new Date();
    await tx.platformSession.updateMany({ where: { userId: session.userId, revokedAt: null }, data: { revokedAt: now } });
    await tx.platformPasswordReset.updateMany({ where: { userId: session.userId, usedAt: null }, data: { usedAt: now } });
    await tx.auditEvent.create({ data: { platformUserId: session.userId, action: 'PASSWORD_CHANGE', entity: 'PlatformUser', entityId: session.userId } });
    return true;
  });
}
