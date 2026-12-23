import {
  effectivePermissions,
} from '../utils/permissions.js';

import {
  isValidId,
} from '../validators/commonValidator.js';

function validateActor(actor) {
  if (
    !isValidId(actor?.arenaId) ||
    !isValidId(actor?.userId)
  ) {
    throw new Error('Acesso negado');
  }
}

// Validação do usuário e das permissões

export async function loadFinancialActor(
  db,
  actor,
  requiredPermissions
) {
  validateActor(actor);

  const arena = await db.arena.findUnique({
    where: {
      id: actor.arenaId,
    },

    select: {
      active: true,
    },
  });

  const user = await db.user.findUnique({
    where: {
      arenaId_id: {
        arenaId: actor.arenaId,
        id: actor.userId,
      },
    },

    include: {
      role: {
        include: {
          permissions: true,
        },
      },

      permissions: true,
    },
  });

  if (!arena?.active || !user?.active) {
    throw new Error('Acesso negado');
  }

  const permissions = effectivePermissions(user);

  if (
    !requiredPermissions.some(
      permission => permissions.includes(permission)
    )
  ) {
    throw new Error('Acesso negado');
  }

  return {
    user,
    permissions,
  };
}

// Transação financeira protegida

export async function withFinancialTransaction(
  db,
  actor,
  requiredPermissions,
  callback,
  options = {}
) {
  validateActor(actor);

  // Após esperar pelo bloqueio, as consultas enxergam os commits anteriores.
  return db.$transaction(async tx => {
    await tx.$queryRaw`
      SELECT id
      FROM "Arena"
      WHERE id = ${actor.arenaId}::uuid
      FOR UPDATE
    `;

    const context = await loadFinancialActor(
      tx,
      actor,
      requiredPermissions
    );

    return callback(tx, context);
  }, { isolationLevel: 'ReadCommitted', ...options });
}

// Auditoria financeira compartilhada

export async function auditFinancialOperation(
  tx,
  actor,
  action,
  entity,
  entityId,
  reason = null
) {
  await tx.auditEvent.create({
    data: {
      arenaId: actor.arenaId,
      userId: actor.userId,
      action,
      entity,
      entityId,
      reason,
    },
  });
}