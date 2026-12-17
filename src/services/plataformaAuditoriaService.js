
import {
  paginationOptions,
  paginatedResult,
} from '../utils/pagination.js';

export async function listPlatformAuditEvents(
  db,
  { page = 1, entity = '' } = {}
) {
  const events = await db.auditEvent.findMany({
    where: {
      platformUserId: {
        not: null,
      },

      ...(entity.trim()
        ? { entity: entity.trim() }
        : {}),
    },

    select: {
      id: true,
      platformUserId: true,
      arenaId: true,
      action: true,
      entity: true,
      entityId: true,
      createdAt: true,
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
