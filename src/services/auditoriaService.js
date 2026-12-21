
import {
  paginationOptions,
  paginatedResult,
} from '../utils/pagination.js';

export async function listAuditEvents(
  db,
  actor,
  {
    page = 1,
    action = '',
    entity = '',
  } = {}
) {
  const events = await db.auditEvent.findMany({
    where: {
      arenaId: actor.arenaId,

      ...(action.trim()
        ? { action: action.trim() }
        : {}),

      ...(entity.trim()
        ? { entity: entity.trim() }
        : {}),
    },

    select: {
      id: true,
      userId: true,
      platformUserId: true,
      systemActor: true,
      action: true,
      entity: true,
      entityId: true,
      reason: true,
      createdAt: true,


      user: {
        select: { name: true },
      },

      platformUser: {
        select: { name: true },
      },
    },

    orderBy: [
      { createdAt: 'desc' },
      { id: 'desc' },
    ],

    ...paginationOptions(page),
  });

  return paginatedResult(
    events,
    page,
    'events'
  );
}
