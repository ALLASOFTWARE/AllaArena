import {
  paginationOptions,
  paginatedResult,
} from '../utils/pagination.js';

function values(input) {
  if (!input || typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 200 ||
      typeof input.amount !== 'string' || !/^\d{1,16}(?:\.\d{1,2})?$/.test(input.amount) ||
      !Number.isSafeInteger(input.trialDays) || input.trialDays < 0 || input.trialDays > 2147483647 ||
      !Number.isSafeInteger(input.toleranceDays) || input.toleranceDays < 0 || input.toleranceDays > 2147483647 ||
      !Number.isSafeInteger(input.userLimit) || input.userLimit < 1 || input.userLimit > 2147483647 ||
      !Number.isSafeInteger(input.courtLimit) || input.courtLimit < 0 || input.courtLimit > 2147483647) throw new Error('Dados inválidos');
  return { name: input.name.trim(), amount: input.amount, trialDays: input.trialDays, toleranceDays: input.toleranceDays, userLimit: input.userLimit, courtLimit: input.courtLimit };
}

export async function createPlan(db, platformUserId, input) {
  const { name, ...version } = values(input);
  return db.$transaction(async tx => {
    const actor = await tx.platformUser.findUnique({ where: { id: platformUserId }, select: { active: true } });
    if (!actor?.active) throw new Error('Acesso negado');
    const plan = await tx.saasPlan.create({ data: { name, versions: { create: version } }, include: { versions: true } });
    await tx.auditEvent.create({ data: { platformUserId, action: 'CREATE', entity: 'SaasPlan', entityId: plan.id } });
    return plan;
  });
}

export async function createPlanVersion(db, platformUserId, planId, input) {
  if (typeof planId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(planId)) throw new Error('Dados inválidos');
  const { name: _name, ...version } = values({ ...input, name: 'versão' });
  return db.$transaction(async tx => {
    const actor = await tx.platformUser.findUnique({ where: { id: platformUserId }, select: { active: true } });
    if (!actor?.active) throw new Error('Acesso negado');
    const plan = await tx.saasPlan.findUnique({ where: { id: planId }, select: { id: true, active: true } });
    if (!plan?.active) throw new Error('Plano não encontrado');
    const created = await tx.saasPlanVersion.create({ data: { planId, ...version } });
    await tx.auditEvent.create({ data: { platformUserId, action: 'CREATE_VERSION', entity: 'SaasPlan', entityId: planId } });
    return created;
  });
}

export async function updatePlan(db, platformUserId, planId, input) {
  if (typeof planId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(planId) || !input || typeof input !== 'object' || Array.isArray(input) ||
      !Object.keys(input).length || Object.keys(input).some(key => !['name', 'active'].includes(key)) ||
      ('name' in input && (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 200)) || ('active' in input && typeof input.active !== 'boolean')) throw new Error('Dados inválidos');
  return db.$transaction(async tx => {
    const actor = await tx.platformUser.findUnique({ where: { id: platformUserId }, select: { active: true } });
    if (!actor?.active) throw new Error('Acesso negado');
    const existing = await tx.saasPlan.findUnique({ where: { id: planId }, select: { id: true } });
    if (!existing) return null;
    const plan = await tx.saasPlan.update({ where: { id: planId }, data: { ...('name' in input ? { name: input.name.trim() } : {}), ...('active' in input ? { active: input.active } : {}) } });
    await tx.auditEvent.create({ data: { platformUserId, action: 'UPDATE', entity: 'SaasPlan', entityId: planId } });
    return plan;
  });
}


export async function listPlans(
  db,
  { page = 1, search = '' } = {}
) {
  const term = search.trim();

  const plans = await db.saasPlan.findMany({
    where: term
      ? {
          name: {
            contains: term,
            mode: 'insensitive',
          },
        }
      : {},

    include: {
      versions: {
        orderBy: {
          createdAt: 'desc',
        },
      },
    },

    orderBy: [
      { name: 'asc' },
      { id: 'asc' },
    ],

    ...paginationOptions(page),
  });

  return paginatedResult(
    plans,
    page,
    'plans'
  );
}
