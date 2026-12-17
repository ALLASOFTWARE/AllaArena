
const arenaSelect = {
  id: true,
  name: true,
  slug: true,
  active: true,
};

export async function getArena(db, actor) {
  return db.arena.findUnique({
    where: {
      id: actor.arenaId,
    },
    select: arenaSelect,
  });
}

export async function updateArena(
  db,
  actor,
  name
) {
  return db.$transaction(async (tx) => {
    const arena = await tx.arena.update({
      where: {
        id: actor.arenaId,
      },
      data: {
        name: name.trim(),
      },
      select: arenaSelect,
    });

    await tx.auditEvent.create({
      data: {
        arenaId: actor.arenaId,
        userId: actor.userId,
        action: 'UPDATE',
        entity: 'Arena',
        entityId: actor.arenaId,
      },
    });

    return arena;
  });
}
