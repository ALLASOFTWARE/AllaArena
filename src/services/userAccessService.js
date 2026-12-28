import {
  hasPermission,
  canAssignRole,
  canManageUser,
} from '../utils/permissions.js';

import {
  requireOperationalSubscription,
} from './assinaturaService.js';

// Protege contra listas abusivas; fica bem acima do total de permissões do sistema.
const MAX_PERMISSIONS = 200;

// Execute somente depois da autenticação e da validação de CSRF na camada HTTP.
export async function updateUserAccess(db, actor, targetId, change) {
  if (!actor?.arenaId || !actor.userId || typeof targetId !== 'string') throw new Error('Acesso negado');
  if (!change || typeof change !== 'object' || Array.isArray(change)) throw new Error('Dados inválidos');
  if (Object.keys(change).some(key => !['active', 'roleId'].includes(key))) throw new Error('Dados inválidos');
  if (change.active !== undefined && typeof change.active !== 'boolean') throw new Error('Dados inválidos');
  if (change.roleId !== undefined && typeof change.roleId !== 'string') throw new Error('Dados inválidos');
  if (actor.userId === targetId) throw new Error('Não é permitido alterar o próprio acesso');
  return db.$transaction(async tx => {
    // Serializa decisões sobre o último proprietário na mesma arena.
    await tx.$queryRaw`SELECT id FROM "Arena" WHERE id = ${actor.arenaId}::uuid FOR UPDATE`;
    const actorUser = await tx.user.findUnique({ where: { arenaId_id: { arenaId: actor.arenaId, id: actor.userId } }, include: { role: { include: { permissions: true } }, permissions: true } });
    if (!actorUser?.active || !hasPermission(actorUser.role.permissions.map(p => p.permission), actorUser.permissions, 'users.manage')) throw new Error('Acesso negado');
    const target = await tx.user.findUnique({ where: { arenaId_id: { arenaId: actor.arenaId, id: targetId } },
      include: {
        role: {
          include: { permissions: true },
        },
        permissions: true,
      },
    });
    if (!target) throw new Error('Usuário não encontrado');
    if (!canManageUser(actorUser, target)) throw new Error('Acesso negado');
    if (!target.active && change.active === true) {
      const subscription = await requireOperationalSubscription(
        tx,
        actor.arenaId
      );
      const activeUsers = await tx.user.count({ where: { arenaId: actor.arenaId, active: true } });
      if (activeUsers >= subscription.version.userLimit) throw new Error('Limite de usuários atingido');
    }
    let newRole;
    if (change.roleId) {
      newRole = await tx.role.findUnique({ where: { arenaId_id: { arenaId: actor.arenaId, id: change.roleId } }, include: { permissions: true } });
      if (!newRole || !canAssignRole(actorUser.role.kind, newRole.kind)) throw new Error('Acesso negado');
      const rolePermissions = actorUser.role.permissions.map(p => p.permission);
      if (newRole.permissions.some(p => !hasPermission(rolePermissions, actorUser.permissions, p.permission))) throw new Error('Acesso negado');
    }
    if (target.active && target.role.kind === 'OWNER' && (change.active === false || (newRole && newRole.kind !== 'OWNER'))) {
      const count = await tx.user.count({ where: { arenaId: actor.arenaId, active: true, role: { kind: 'OWNER' } } });
      if (count <= 1) throw new Error('Último proprietário ativo');
    }
    const updated = await tx.user.update({ where: { arenaId_id: { arenaId: actor.arenaId, id: targetId } }, data: { ...(change.active !== undefined ? { active: change.active } : {}), ...(newRole ? { roleId: newRole.id } : {}) }, select: { id: true, arenaId: true, name: true, active: true, roleId: true } });
    await tx.userSession.updateMany({ where: { arenaId: actor.arenaId, userId: targetId, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.auditEvent.create({ data: { arenaId: actor.arenaId, userId: actor.userId, action: 'UPDATE_ACCESS', entity: 'User', entityId: targetId } });
    return updated;
  });
}

export async function updateUserPermissions(db, actor, targetId, changes) {
  if (!actor?.arenaId || !actor.userId || actor.userId === targetId || !Array.isArray(changes) || changes.length < 1 || changes.length > MAX_PERMISSIONS ||
      changes.some(item => !item || typeof item.permission !== 'string' || !/^[a-z][a-z0-9.]{0,79}$/.test(item.permission) || typeof item.allowed !== 'boolean') ||
      new Set(changes.map(item => item.permission)).size !== changes.length) throw new Error('Dados inválidos');
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Arena" WHERE id = ${actor.arenaId}::uuid FOR UPDATE`;
    const actorUser = await tx.user.findUnique({ where: { arenaId_id: { arenaId: actor.arenaId, id: actor.userId } }, include: { role: { include: { permissions: true } }, permissions: true } });
    const target = await tx.user.findUnique({ where: { arenaId_id: { arenaId: actor.arenaId, id: targetId } },
      include: {
        role: {
          include: { permissions: true },
        },
        permissions: true,
      },
    });
    if (!actorUser?.active || !hasPermission(actorUser.role.permissions.map(p => p.permission), actorUser.permissions, 'users.manage')) throw new Error('Acesso negado');
    if (!target) throw new Error('Usuário não encontrado');
    if (!canManageUser(actorUser, target)) throw new Error('Acesso negado');
    const permissions = actorUser.role.permissions.map(p => p.permission);
    if (changes.some(item => item.allowed && !hasPermission(permissions, actorUser.permissions, item.permission))) throw new Error('Acesso negado');
    for (const item of changes) {
      await tx.userPermission.upsert({ where: { arenaId_userId_permission: { arenaId: actor.arenaId, userId: targetId, permission: item.permission } },
        create: { arenaId: actor.arenaId, userId: targetId, ...item }, update: { allowed: item.allowed } });
    }
    await tx.userSession.updateMany({ where: { arenaId: actor.arenaId, userId: targetId, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.auditEvent.create({ data: { arenaId: actor.arenaId, userId: actor.userId, action: 'UPDATE_PERMISSIONS', entity: 'User', entityId: targetId } });
  });
}

export async function updateRolePermissions(db, actor, roleId, permissions) {
  if (!actor?.arenaId || !actor.userId || !Array.isArray(permissions) || permissions.length > MAX_PERMISSIONS ||
      permissions.some(p => typeof p !== 'string' || !/^[a-z][a-z0-9.]{0,79}$/.test(p)) || new Set(permissions).size !== permissions.length) throw new Error('Dados inválidos');
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Arena" WHERE id = ${actor.arenaId}::uuid FOR UPDATE`;
    const acting = await tx.user.findUnique({ where: { arenaId_id: { arenaId: actor.arenaId, id: actor.userId } }, include: { role: { include: { permissions: true } }, permissions: true } });
    if (!acting?.active || !hasPermission(acting.role.permissions.map(p => p.permission), acting.permissions, 'users.manage')) throw new Error('Acesso negado');
    const role = await tx.role.findUnique({ where: { arenaId_id: { arenaId: actor.arenaId, id: roleId } },
      include: { permissions: true },
    });

    if (!role) throw new Error('Perfil não encontrado');
    if (role.id === acting.roleId || !canManageUser(acting, { role, permissions: [] }) ||
        permissions.some(p => !hasPermission(acting.role.permissions.map(item => item.permission), acting.permissions, p))) throw new Error('Acesso negado');
    const members = await tx.user.findMany({
      where: {
        arenaId: actor.arenaId,
        roleId,
      },
      select: {
        permissions: true,
      },
    });

    if (
      members.some(member =>
        !canManageUser(acting, {
          role,
          permissions: member.permissions,
        })
      )
    ) {
      throw new Error('Acesso negado');
    }

    await tx.rolePermission.deleteMany({
      where: {
        arenaId: actor.arenaId,
        roleId,
      },
    });
    if (permissions.length) await tx.rolePermission.createMany({ data: permissions.map(permission => ({ arenaId: actor.arenaId, roleId, permission })) });
    await tx.userSession.updateMany({ where: { arenaId: actor.arenaId, revokedAt: null, user: { roleId } }, data: { revokedAt: new Date() } });
    await tx.auditEvent.create({ data: { arenaId: actor.arenaId, userId: actor.userId, action: 'UPDATE_ROLE_PERMISSIONS', entity: 'Role', entityId: roleId } });
  });
}

export async function createStockRole(db, actor) {
  if (!actor?.arenaId || !actor.userId) throw new Error('Acesso negado');
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Arena" WHERE id = ${actor.arenaId}::uuid FOR UPDATE`;
    const acting = await tx.user.findUnique({ where: { arenaId_id: { arenaId: actor.arenaId, id: actor.userId } }, include: { role: { include: { permissions: true } }, permissions: true } });
    if (!acting?.active || !['OWNER', 'ADMIN'].includes(acting.role.kind) || !hasPermission(acting.role.permissions.map(p => p.permission), acting.permissions, 'users.manage')) throw new Error('Acesso negado');
    const role = await tx.role.create({ data: { arenaId: actor.arenaId, kind: 'STOCK' }, select: { id: true, kind: true } });
    await tx.auditEvent.create({ data: { arenaId: actor.arenaId, userId: actor.userId, action: 'CREATE_ROLE', entity: 'Role', entityId: role.id } });
    return role;
  });
}

export async function listRoles(db, actor) {
  return db.role.findMany({
    where: {
      arenaId: actor.arenaId,
    },

    select: {
      id: true,
      kind: true,

      permissions: {
        select: {
          permission: true,
        },
      },
    },
  });
}

export async function getUserPermissions(
  db,
  actor,
  userId
) {
  return db.user.findUnique({
    where: {
      arenaId_id: {
        arenaId: actor.arenaId,
        id: userId,
      },
    },

    select: {
      id: true,

      role: {
        select: {
          kind: true,

          permissions: {
            select: {
              permission: true,
            },
          },
        },
      },

      permissions: {
        select: {
          permission: true,
          allowed: true,
        },
      },
    },
  });
}
