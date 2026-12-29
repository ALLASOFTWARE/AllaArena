import { hashPassword } from '../utils/security.js';
import {
  paginationOptions,
  paginatedResult,
} from '../utils/pagination.js';

const roles = ['OWNER', 'ADMIN', 'FINANCE', 'ATTENDANT', 'WAITER'];
// Permissões iniciais mínimas; cada perfil é personalizável por ação autorizada.
const ownerPermissions = [
  'arena.read',
  'arena.edit',
  'users.read',
  'users.manage',
  'clients.read',
  'clients.write',
  'audit.read',
  'cash.read',
  'cash.read.all',
  'cash.manage',
  'cash.open',
  'cash.close',
  'cash.close.other',
  'cash.supply',
  'cash.withdraw',
  'charges.read',
  'charges.create',
  'charges.cancel',
  'payments.read',
  'payments.receive',
  'payments.reverse',
  'payables.read',
  'payables.create',
  'payables.update',
  'payables.cancel',
  'payables.pay',
  'payables.reverse',
  'expenses.categories.manage',
  'expenses.recurring.manage',
  'products.read',
  'products.create',
  'products.update',
  'products.categories.manage',
  'stock.read',
  'stock.adjust',
  'stock.policy.manage',
  'sales.read',
  'sales.open',
  'sales.edit',
  'sales.close',
  'sales.fiado',
  'sales.cancel',
  'sales.reverse',
  'sales.reopen',
  'sales.discount',
  'sales.transfer',
  'tables.manage',
  'associations.read',
  'associations.manage',
  'lessons.read',
  'lessons.manage',
  'whatsapp.read',
  'whatsapp.manage',
  'courts.read',
  'courts.manage',
  'reservations.read',
  'reservations.manage',
];

export async function createArena(db, platformUserId, input) {
  if (!input || typeof input.name !== 'string' || !input.name.trim() || input.name.length > 200 ||
      typeof input.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.slug) || input.slug.length > 80 ||
      typeof input.ownerName !== 'string' || !input.ownerName.trim() || input.ownerName.length > 200 ||
      typeof input.ownerEmail !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.ownerEmail.trim()) || input.ownerEmail.length > 254) throw new Error('Dados inválidos');
  const passwordHash = await hashPassword(input.ownerPassword);
  const email = input.ownerEmail.trim().toLowerCase();
  return db.$transaction(async tx => {
    const admin = await tx.platformUser.findUnique({ where: { id: platformUserId } });
    if (!admin?.active) throw new Error('Acesso negado');
    const arena = await tx.arena.create({ data: { name: input.name.trim(), slug: input.slug } });
    let ownerRole;
    for (const kind of roles) {
      const role = await tx.role.create({ data: { arenaId: arena.id, kind } });
      if (kind === 'OWNER') ownerRole = role;
    }
    await tx.rolePermission.createMany({ data: ownerPermissions.map(permission => ({ arenaId: arena.id, roleId: ownerRole.id, permission })) });
    const owner = await tx.user.create({ data: { arenaId: arena.id, roleId: ownerRole.id, name: input.ownerName.trim(), email, passwordHash }, select: { id: true, name: true, email: true } });
    await tx.auditEvent.create({ data: { arenaId: arena.id, platformUserId, action: 'CREATE', entity: 'Arena', entityId: arena.id } });
    return { arena, owner };
  });
}

export async function updateArena(db, platformUserId, arenaId, change) {
  if (typeof arenaId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(arenaId) ||
      !change || typeof change !== 'object' || Array.isArray(change) || Object.keys(change).length === 0 ||
      Object.keys(change).some(key => !['name', 'active'].includes(key)) ||
      ('name' in change && (typeof change.name !== 'string' || !change.name.trim() || change.name.trim().length > 200)) ||
      ('active' in change && typeof change.active !== 'boolean')) throw new Error('Dados inválidos');
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Arena" WHERE id = ${arenaId}::uuid FOR UPDATE`;
    const actor = await tx.platformUser.findUnique({ where: { id: platformUserId }, select: { active: true } });
    if (!actor?.active) throw new Error('Acesso negado');
    const current = await tx.arena.findUnique({ where: { id: arenaId }, select: { id: true } });
    if (!current) return null;
    const arena = await tx.arena.update({ where: { id: arenaId }, data: { ...('name' in change ? { name: change.name.trim() } : {}), ...('active' in change ? { active: change.active } : {}) } });
    if (change.active === false) await tx.userSession.updateMany({ where: { arenaId, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.auditEvent.create({ data: { platformUserId, arenaId, action: 'UPDATE', entity: 'Arena', entityId: arenaId } });
    return arena;
  });
}


export async function listArenas(
  db,
  { page = 1, search = '' } = {}
) {
  const term = search.trim();

  const arenas = await db.arena.findMany({
    where: term
      ? {
          OR: [
            {
              name: {
                contains: term,
                mode: 'insensitive',
              },
            },
            {
              slug: {
                contains: term,
                mode: 'insensitive',
              },
            },
          ],
        }
      : {},

    select: {
      id: true,
      slug: true,
      name: true,
      active: true,
      createdAt: true,
    },

    orderBy: [
      { name: 'asc' },
      { id: 'asc' },
    ],

    ...paginationOptions(page),
  });

  return paginatedResult(
    arenas,
    page,
    'arenas'
  );
}
