const statuses = new Set(['TRIAL', 'ACTIVE', 'OVERDUE', 'SUSPENDED', 'CANCELED']);
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
function dateOnly(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Dados inválidos');
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== value) throw new Error('Dados inválidos');
  return date;
}

export async function assignSubscription(db, actorId, arenaId, input) {
  if (!uuid(arenaId) || !uuid(input?.versionId) || !statuses.has(input?.status)) throw new Error('Dados inválidos');
  const dueDate = dateOnly(input.dueDate);
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Arena" WHERE id = ${arenaId}::uuid FOR UPDATE`;
    const actor = await tx.platformUser.findUnique({ where: { id: actorId }, select: { active: true } });
    const arena = await tx.arena.findUnique({ where: { id: arenaId }, select: { id: true } });
    const version = await tx.saasPlanVersion.findUnique({ where: { id: input.versionId }, include: { plan: { select: { active: true } } } });
    if (!actor?.active) throw new Error('Acesso negado');
    if (!arena || !version?.plan.active) throw new Error('Dados inválidos');
    const existing = await tx.subscription.findFirst({ where: { arenaId, endedAt: null }, select: { id: true } });
    if (existing) throw new Error('Assinatura vigente já existe');
    const subscription = await tx.subscription.create({ data: { arenaId, versionId: input.versionId, status: input.status, startsAt: new Date(), dueDate } });
    await tx.auditEvent.create({ data: { platformUserId: actorId, arenaId, action: `SUBSCRIPTION_CREATED_${input.status}`, entity: 'Subscription', entityId: subscription.id } });
    return subscription;
  });
}

export async function changeSubscriptionStatus(db, actorId, arenaId, subscriptionId, status) {
  if (!uuid(arenaId) || !uuid(subscriptionId) || !statuses.has(status)) throw new Error('Dados inválidos');
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Arena" WHERE id = ${arenaId}::uuid FOR UPDATE`;
    const actor = await tx.platformUser.findUnique({ where: { id: actorId }, select: { active: true } });
    if (!actor?.active) throw new Error('Acesso negado');
    const current = await tx.subscription.findFirst({ where: { id: subscriptionId, arenaId, endedAt: null } });
    if (!current) return null;
    if (current.status === status) return current;
    const updated = await tx.subscription.update({ where: { id: current.id }, data: { status } });
    await tx.auditEvent.create({ data: { platformUserId: actorId, arenaId, action: `SUBSCRIPTION_${current.status}_TO_${status}`, entity: 'Subscription', entityId: subscriptionId } });
    return updated;
  });
}

export async function replaceSubscription(db, actorId, arenaId, subscriptionId, input) {
  if (!uuid(arenaId) || !uuid(subscriptionId) || !uuid(input?.versionId) || !statuses.has(input?.status)) throw new Error('Dados inválidos');
  const dueDate = dateOnly(input.dueDate);
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Arena" WHERE id = ${arenaId}::uuid FOR UPDATE`;
    const actor = await tx.platformUser.findUnique({ where: { id: actorId }, select: { active: true } });
    if (!actor?.active) throw new Error('Acesso negado');
    const current = await tx.subscription.findFirst({ where: { id: subscriptionId, arenaId, endedAt: null } });
    if (!current) return null;
    const version = await tx.saasPlanVersion.findUnique({ where: { id: input.versionId }, include: { plan: { select: { active: true } } } });
    if (!version?.plan.active) throw new Error('Dados inválidos');
    const now = new Date();
    await tx.subscription.update({ where: { id: current.id }, data: { endedAt: now } });
    const next = await tx.subscription.create({ data: { arenaId, versionId: input.versionId, status: input.status, startsAt: now, dueDate } });
    await tx.auditEvent.create({ data: { platformUserId: actorId, arenaId, action: 'SUBSCRIPTION_REPLACED', entity: 'Subscription', entityId: next.id } });
    return next;
  });
}

export async function listSubscriptions(
  db,
  arenaId
) {
  return db.subscription.findMany({
    where: {
      arenaId,
    },

    include: {
      version: {
        include: {
          plan: true,
        },
      },
    },

    orderBy: {
      startsAt: 'desc',
    },

    take: 100,
  });
}

// A situação é administrada manualmente pelo superadmin.
// A tolerância utiliza dias civis.

const DAY_MS = 86400000;

const saasCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function canOperateSubscription(
  subscription,
  now = new Date()
) {
  if (
    !subscription ||
    subscription.endedAt ||
    !subscription.version
  ) {
    return false;
  }

  if (['ACTIVE', 'TRIAL'].includes(subscription.status)) {
    return true;
  }

  if (subscription.status !== 'OVERDUE') {
    return false;
  }

  const {
    dueDate,
    version: { toleranceDays },
  } = subscription;

  if (
    !(dueDate instanceof Date) ||
    !Number.isFinite(dueDate.getTime()) ||
    !Number.isSafeInteger(toleranceDays) ||
    toleranceDays < 0 ||
    !(now instanceof Date) ||
    !Number.isFinite(now.getTime())
  ) {
    return false;
  }

  const parts = Object.fromEntries(
    saasCalendar.formatToParts(now).map(
      ({ type, value }) => [type, value]
    )
  );

  const today = Date.parse(
    `${parts.year}-${parts.month}-${parts.day}T00:00:00Z`
  ) / DAY_MS;

  const due = Math.floor(
    dueDate.getTime() / DAY_MS
  );

  return today <= due + toleranceDays;
}

// Utilizar na mesma transação da operação,
// após adquirir o lock da arena.

export async function requireOperationalSubscription(
  tx,
  arenaId
) {
  const subscription = await tx.subscription.findFirst({
    where: {
      arenaId,
      endedAt: null,
    },
    include: {
      version: true,
    },
  });

  if (!canOperateSubscription(subscription)) {
    throw new Error('Assinatura vigente necessária');
  }

  return subscription;
}
