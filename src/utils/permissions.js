export function hasPermission(rolePermissions, overrides, permission) {
  const explicit = overrides.find(entry => entry.permission === permission);
  return explicit ? explicit.allowed === true : rolePermissions.includes(permission);
}

export function canAssignPermissions(actorPermissions, requestedPermissions) {
  return requestedPermissions.every(permission => actorPermissions.includes(permission));
}

export function canAssignRole(actorKind, targetKind) {
  if (actorKind === 'WAITER' || actorKind === 'ATTENDANT' || actorKind === 'FINANCE') return false;
  if (targetKind === 'ADMIN' || targetKind === 'OWNER') return actorKind === 'OWNER';
  return actorKind === 'OWNER' || actorKind === 'ADMIN';
}

// Considera o perfil e as permissões individuais.

export function effectivePermissions(user) {
  const base =
    user.role.permissions?.map(
      item => item.permission
    ) ?? [];

  const overrides = user.permissions ?? [];

  const candidates = new Set([
    ...base,
    ...overrides.map(item => item.permission),
  ]);

  return [...candidates].filter(permission =>
    hasPermission(base, overrides, permission)
  );
}

export function canManageUser(actor, target) {
  if (!actor?.active || !target?.role) {
    return false;
  }

  if (
    ['OWNER', 'ADMIN'].includes(target.role.kind) &&
    actor.role.kind !== 'OWNER'
  ) {
    return false;
  }

  const allowed = effectivePermissions(actor);

  return (
    allowed.includes('users.manage') &&
    canAssignPermissions(
      allowed,
      effectivePermissions(target)
    )
  );
}
