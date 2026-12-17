import { hashPassword } from '../utils/security.js';
import {
  hasPermission,
  canAssignRole,
  canManageUser,
} from '../utils/permissions.js';

import {
  requireOperationalSubscription,
} from './assinaturaService.js';
import {
  paginationOptions,
  paginatedResult,
} from '../utils/pagination.js';

export async function createUser(db, actor, input) {
  if (!actor?.arenaId || !actor.userId || !input || typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 200 ||
      typeof input.email !== 'string' || input.email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()) ||
      typeof input.roleId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.roleId)) throw new Error('Dados inválidos');
  const passwordHash = await hashPassword(input.password);
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Arena" WHERE id = ${actor.arenaId}::uuid FOR UPDATE`;
    const acting = await tx.user.findUnique({ where: { arenaId_id: { arenaId: actor.arenaId, id: actor.userId } }, include: { role: { include: { permissions: true } }, permissions: true } });
    if (!acting?.active || !hasPermission(acting.role.permissions.map(p => p.permission), acting.permissions, 'users.manage')) throw new Error('Acesso negado');
    const role = await tx.role.findUnique({ where: { arenaId_id: { arenaId: actor.arenaId, id: input.roleId } }, include: { permissions: true } });
    if (!role || !canAssignRole(acting.role.kind, role.kind) || role.permissions.some(p => !hasPermission(acting.role.permissions.map(item => item.permission), acting.permissions, p.permission))) throw new Error('Acesso negado');
    const subscription = await requireOperationalSubscription(
        tx,
        actor.arenaId
      );
    const count = await tx.user.count({ where: { arenaId: actor.arenaId, active: true } });
    if (count >= subscription.version.userLimit) throw new Error('Limite de usuários atingido');
    const user = await tx.user.create({ data: { arenaId: actor.arenaId, roleId: role.id, name: input.name.trim(), email: input.email.trim().toLowerCase(), passwordHash },
      select: { id: true, name: true, email: true, active: true, roleId: true } });
    await tx.auditEvent.create({ data: { arenaId: actor.arenaId, userId: actor.userId, action: 'CREATE', entity: 'User', entityId: user.id } });
    return user;
  });
}

export async function updateUserProfile(db, actor, targetId, input) {
  if (!actor?.arenaId || !actor.userId || !input || typeof input !== 'object' || Array.isArray(input) || !Object.keys(input).length ||
      Object.keys(input).some(key => !['name', 'email'].includes(key)) ||
      ('name' in input && (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 200)) ||
      ('email' in input && (typeof input.email !== 'string' || input.email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())))) throw new Error('Dados inválidos');
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Arena" WHERE id = ${actor.arenaId}::uuid FOR UPDATE`;
    const acting = await tx.user.findUnique({ where: { arenaId_id: { arenaId: actor.arenaId, id: actor.userId } }, include: { role: { include: { permissions: true } }, permissions: true } });
    if (!acting?.active || !hasPermission(acting.role.permissions.map(p => p.permission), acting.permissions, 'users.manage')) throw new Error('Acesso negado');
    const target = await tx.user.findUnique({ where: { arenaId_id: { arenaId: actor.arenaId, id: targetId } },
      include: {
        role: {
          include: { permissions: true },
        },
        permissions: true,
      },
    });
    if (!target) return null;
    if (!canManageUser(acting, target)) throw new Error('Acesso negado');
    const email = 'email' in input ? input.email.trim().toLowerCase() : target.email;
    const user = await tx.user.update({ where: { arenaId_id: { arenaId: actor.arenaId, id: targetId } }, data: { ...('name' in input ? { name: input.name.trim() } : {}), ...('email' in input ? { email } : {}) }, select: { id: true, name: true, email: true, active: true, roleId: true } });
    if (email !== target.email) await tx.userSession.updateMany({ where: { arenaId: actor.arenaId, userId: targetId, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.auditEvent.create({ data: { arenaId: actor.arenaId, userId: actor.userId, action: 'UPDATE_PROFILE', entity: 'User', entityId: targetId } });
    return user;
  });
}

export async function listUsers(
  db,
  actor,
  { page = 1, search = '' } = {}
) {
  const term = search.trim();

  const users = await db.user.findMany({
    where: {
      arenaId: actor.arenaId,

      ...(term
        ? {
            OR: [
              {
                name: {
                  contains: term,
                  mode: 'insensitive',
                },
              },
              {
                email: {
                  contains: term,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
    },

    ...paginationOptions(page),

    orderBy: [
      { name: 'asc' },
      { id: 'asc' },
    ],

    select: {
      id: true,
      name: true,
      email: true,
      active: true,
      role: {
        select: {
          id: true,
          kind: true,
        },
      },
    },
  });

  return paginatedResult(
    users,
    page,
    'users'
  );
}
