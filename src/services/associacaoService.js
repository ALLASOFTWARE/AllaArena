import {
  AgendaError,
  assertGroupCourtAvailable,
} from './agendaAvailability.js';

import { chargeSelect, serializeCharge } from './cobrancaService.js';
import { generateMembershipInvoices, pendingMembershipInvoices } from './geracaoMensalidadeService.js';
import * as v from '../validators/associacaoValidator.js';
import { parseChargeId } from '../validators/cobrancaValidator.js';

import {
  loadFinancialActor,
  withFinancialTransaction,
  auditFinancialOperation,
} from './financeiroAccessService.js';

import { requireOperationalSubscription } from './assinaturaService.js';

import {
  paginationOptions,
  paginatedResult,
} from '../utils/pagination.js';

import { todayBrazil } from '../utils/mensalidade.js';

export class AssociationError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const fail = (status, message) => {
  throw new AssociationError(status, message);
};

const scoped = (actor, id) => ({
  arenaId_id: {
    arenaId: actor.arenaId,
    id,
  },
});

const parse = (parser, ...args) => {
  try {
    return parser(...args);
  } catch (error) {
    fail(400, error.message);
  }
};

const pathId = value => {
  try {
    return parseChargeId(value);
  } catch {
    fail(404, 'Registro não encontrado');
  }
};

const planJSON = p => ({
  ...p,
  amount: p.amount.toFixed(2),
});

const groupInclude = {
  plan: true,
  schedules: {
    orderBy: [
      { weekDay: 'asc' },
      { startMinute: 'asc' },
    ],
  },
};

const groupJSON = g => ({
  ...g,
  plan: planJSON(g.plan),
});

const memberInclude = {
  client: {
    select: {
      id: true,
      name: true,
      active: true,
    },
  },
  group: {
    select: {
      id: true,
      name: true,
      active: true,
    },
  },
  plan: {
    select: {
      id: true,
      name: true,
    },
  },
};

function memberJSON(m) {
  const today = todayBrazil();

  return {
    ...m,
    monthlyAmount: m.monthlyAmount.toFixed(2),
    firstMonthAmount: m.firstMonthAmount?.toFixed(2) ?? null,

    status: m.canceledBeforeStart ? 'ENDED'
      : m.startsOn > today ? 'SCHEDULED'
      : m.endsOn && m.endsOn < today ? 'ENDED' : 'ACTIVE',
  };
}

const nameFilter = search => search
  ? {
    name: {
      contains: search,
      mode: 'insensitive',
    },
  }
  : {};

const activeFilter = status => status === 'ALL'
  ? {}
  : { active: status === 'ACTIVE' };

async function write(db, actor, fn) {
  return withFinancialTransaction(
    db,
    actor,
    ['associations.manage'],
    async (tx, ctx) => {
      if (!ctx.permissions.includes('associations.read')) {
        fail(403, 'Acesso negado');
      }

      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      return fn(tx);
    }
  );
}

async function getRecord(model, actor, id, label) {
  const row = await model.findUnique({
    where: scoped(actor, id),
  });

  if (!row) fail(404, label + ' não encontrado');

  return row;
}

function version(row, expected) {
  if (row.updatedAt.toISOString() !== expected) {
    fail(409, 'Registro alterado. Atualize os dados');
  }
}

async function uniqueName(model, actor, name, id) {
  const duplicate = await model.findFirst({
    where: {
      arenaId: actor.arenaId,
      name: {
        equals: name,
        mode: 'insensitive',
      },
      ...(id ? { id: { not: id } } : {}),
    },
  });

  if (duplicate) fail(409, 'Nome já cadastrado');
}

// PLANOS

export async function listPlans(db, actor, input = {}) {
  await loadFinancialActor(db, actor, ['associations.read']);

  const q = parse(v.parseAssociationQuery, input);

  const records = await db.associationPlan.findMany({
    where: {
      arenaId: actor.arenaId,
      ...nameFilter(q.search),
      ...activeFilter(q.status),
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    ...paginationOptions(q.page),
  });

  return paginatedResult(records.map(planJSON), q.page, 'plans');
}

export async function createPlan(db, actor, input) {
  const data = parse(v.parsePlan, input);

  return write(db, actor, async tx => {
    await uniqueName(tx.associationPlan, actor, data.name);

    const row = await tx.associationPlan.create({
      data: {
        ...data,
        arenaId: actor.arenaId,
      },
    });

    await auditFinancialOperation(
      tx, actor, 'CREATE', 'AssociationPlan', row.id
    );

    return planJSON(row);
  });
}

export async function updatePlan(db, actor, id, input) {
  id = pathId(id);

  const { expectedUpdatedAt, ...data } =
    parse(v.parsePlan, input, true);

  return write(db, actor, async tx => {
    const previous = await getRecord(
      tx.associationPlan, actor, id, 'Plano'
    );

    version(previous, expectedUpdatedAt);

    await uniqueName(
      tx.associationPlan, actor, data.name, id
    );

    const row = await tx.associationPlan.update({
      where: scoped(actor, id),
      data,
    });

    await auditFinancialOperation(
      tx, actor, 'UPDATE', 'AssociationPlan', id
    );

    return planJSON(row);
  });
}

// GRUPOS

export async function listGroups(db, actor, input = {}) {
  await loadFinancialActor(db, actor, ['associations.read']);

  const q = parse(v.parseAssociationQuery, input);

  const records = await db.associationGroup.findMany({
    where: {
      arenaId: actor.arenaId,
      ...nameFilter(q.search),
      ...activeFilter(q.status),
    },
    include: groupInclude,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    ...paginationOptions(q.page),
  });

  return paginatedResult(records.map(groupJSON), q.page, 'groups');
}

export async function createGroup(db, actor, input) {
  const { schedules, ...data } = parse(v.parseGroup, input);

  return write(db, actor, async tx => {
    const plan = await getRecord(
      tx.associationPlan, actor, data.planId, 'Plano'
    );

    if (!plan.active) fail(409, 'Plano inativo');

    await uniqueName(tx.associationGroup, actor, data.name);

    const row = await tx.associationGroup.create({
      data: {
        ...data,
        arenaId: actor.arenaId,
      },
    });

    await tx.associationSchedule.createMany({
      data: schedules.map(s => ({
        ...s,
        arenaId: actor.arenaId,
        groupId: row.id,
      })),
    });

    await auditFinancialOperation(
      tx, actor, 'CREATE', 'AssociationGroup', row.id
    );

    return groupJSON(
      await tx.associationGroup.findUniqueOrThrow({
        where: scoped(actor, row.id),
        include: groupInclude,
      })
    );
  });
}

export async function updateGroup(db, actor, id, input) {
  id = pathId(id);

  const { expectedUpdatedAt, schedules, ...data } =
    parse(v.parseGroup, input, true);

  return write(db, actor, async tx => {
    const previous = await getRecord(
      tx.associationGroup, actor, id, 'Grupo'
    );

    version(previous, expectedUpdatedAt);

    const plan = await getRecord(
      tx.associationPlan, actor, data.planId, 'Plano'
    );

    if (
      !plan.active &&
      (
        data.planId !== previous.planId ||
        (!previous.active && data.active)
      )
    ) {
      fail(409, 'Plano inativo');
    }

    if (
      !data.active &&
      await tx.associationMember.count({
        where: {
          canceledBeforeStart: false,
          arenaId: actor.arenaId,
          groupId: id,
          OR: [
            { endsOn: null },
            { endsOn: { gte: todayBrazil() } },
          ],
        },
      })
    ) {
      fail(409, 'Encerre os vínculos antes de inativar o grupo');
    }

    await uniqueName(
      tx.associationGroup, actor, data.name, id
    );

    if (previous.courtId && data.active) {
      try {
        await assertGroupCourtAvailable(
          tx, actor.arenaId, id, previous.courtId, schedules
        );
      } catch (error) {
        if (error instanceof AgendaError) {
          fail(error.status, error.message);
        }
        throw error;
      }
    }

    await tx.associationGroup.update({
      where: scoped(actor, id),
      data,
    });

    await tx.associationSchedule.deleteMany({
      where: {
        arenaId: actor.arenaId,
        groupId: id,
      },
    });

    await tx.associationSchedule.createMany({
      data: schedules.map(s => ({
        ...s,
        arenaId: actor.arenaId,
        groupId: id,
      })),
    });

    await auditFinancialOperation(
      tx, actor, 'UPDATE', 'AssociationGroup', id
    );

    return groupJSON(
      await tx.associationGroup.findUniqueOrThrow({
        where: scoped(actor, id),
        include: groupInclude,
      })
    );
  });
}

// ASSOCIADOS

export async function listMembers(db, actor, input = {}) {
  await loadFinancialActor(db, actor, ['associations.read']);

  const q = parse(v.parseAssociationQuery, input, true);
  const today = todayBrazil();

  const status = q.status === 'ACTIVE'
    ? {
        canceledBeforeStart: false,
        startsOn: { lte: today },
        OR: [
          { endsOn: null },
          { endsOn: { gte: today } },
        ],
      }
    : q.status === 'ENDED'
      ? {
          OR: [
            { canceledBeforeStart: true },
            { endsOn: { lt: today } },
          ],
        }
      : q.status === 'SCHEDULED'
        ? {
            canceledBeforeStart: false,
            startsOn: { gt: today },
          }
        : {};

  const records = await db.associationMember.findMany({
    where: {
      arenaId: actor.arenaId,
      ...status,

      ...(q.groupId ? { groupId: q.groupId } : {}),
      ...(q.clientId ? { clientId: q.clientId } : {}),

      ...(q.search
        ? { client: nameFilter(q.search) }
        : {}),
    },
    include: memberInclude,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    ...paginationOptions(q.page),
  });

  return paginatedResult(
    records.map(memberJSON), q.page, 'members'
  );
}

export async function listClients(db, actor, input = {}) {
  const ctx = await loadFinancialActor(
    db, actor, ['associations.read']
  );

  if (!ctx.permissions.includes('associations.manage')) {
    fail(403, 'Acesso negado');
  }

  const q = parse(v.parseAssociationQuery, input);

  const records = await db.client.findMany({
    where: {
      arenaId: actor.arenaId,
      active: true,
      ...nameFilter(q.search),
    },
    select: {
      id: true,
      name: true,
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    ...paginationOptions(q.page),
  });

  return paginatedResult(records, q.page, 'clients');
}

export async function createMember(db, actor, input) {
  const data = parse(v.parseMember, input);

  return write(db, actor, async tx => {
    const group = await getRecord(
      tx.associationGroup, actor, data.groupId, 'Grupo'
    );

    const plan = await getRecord(
      tx.associationPlan, actor, group.planId, 'Plano'
    );

    const client = await getRecord(
      tx.client, actor, data.clientId, 'Cliente'
    );

    if (!group.active || !plan.active || !client.active) {
      fail(409, 'Grupo, plano ou cliente inativo');
    }

    const existing = await tx.associationMember.count({
      where: {
          canceledBeforeStart: false,
        arenaId: actor.arenaId,
        groupId: group.id,
        clientId: client.id,
        OR: [
          { endsOn: null },
          { endsOn: { gte: data.startsOn } },
        ],
      },
    });

    if (existing) {
      fail(409, 'Cliente já possui vínculo neste grupo no período');
    }

    const row = await tx.associationMember.create({
      data: {
        arenaId: actor.arenaId,
        groupId: group.id,
        planId: plan.id,
        clientId: client.id,
        startsOn: data.startsOn,
        monthlyAmount:
          data.monthlyAmount ?? plan.amount.toFixed(2),
        firstMonthAmount: data.firstMonthAmount,
        dueDay: data.dueDay ?? plan.dueDay,
      },
      include: memberInclude,
    });

    await auditFinancialOperation(
      tx, actor, 'CREATE', 'AssociationMember', row.id
    );

    await generateMembershipInvoices(tx, actor.arenaId, row.id);

    return memberJSON(row);
  });
}

export async function updateMember(db, actor, id, input) {
  id = pathId(id);

  const {
    expectedUpdatedAt,
    ...data
  } = parse(v.parseMemberUpdate, input);

  return write(db, actor, async tx => {
    const member = await getRecord(
      tx.associationMember, actor, id, 'Vínculo'
    );

    version(member, expectedUpdatedAt);

    const today = todayBrazil();

    if (
      member.canceledBeforeStart ||
      (member.endsOn && member.endsOn <= today)
    ) {
      fail(409, 'Vínculo encerrado');
    }

    if (member.startsOn <= today) {
      if (
        'firstMonthAmount' in data &&
        data.firstMonthAmount !==
          (member.firstMonthAmount?.toFixed(2) ?? null)
      ) {
        fail(409, 'O valor inicial só pode ser alterado antes da adesão');
      }

      // Preserva as condições anteriores nas competências já devidas.

      await generateMembershipInvoices(
        tx, actor.arenaId, id
      );

      const origins = await tx.chargeOrigin.findMany({
        where: {
          arenaId: actor.arenaId,
          kind: 'MEMBERSHIP',
          membershipId: id,
        },
        select: {
          membershipCompetenceDate: true,
        },
      });

      if (
        pendingMembershipInvoices(
          member,
          today,
          origins.map(o => o.membershipCompetenceDate),
          1
        ).length
      ) {
        fail(
          409,
          'Aguarde a geração das mensalidades anteriores e tente novamente'
        );
      }
    }

    const row = await tx.associationMember.update({
      where: scoped(actor, id),
      data,
      include: memberInclude,
    });

    await auditFinancialOperation(
      tx, actor, 'UPDATE', 'AssociationMember', id
    );

    return memberJSON(row);
  });
}

export async function endMember(db, actor, id, input) {
  id = pathId(id);

  const data = parse(v.parseMemberEnding, input);

  return write(db, actor, async tx => {
    const member = await getRecord(
      tx.associationMember, actor, id, 'Vínculo'
    );

    version(member, data.expectedUpdatedAt);

    const today = todayBrazil();

    const endsOn = data.endsOn ?? today;

    if (
      member.canceledBeforeStart ||
      (member.endsOn && member.endsOn < today)
    ) {
      fail(409, 'Vínculo encerrado');
    }

    if (endsOn < today) {
      fail(409, 'Não é possível encerrar com data retroativa');
    }

    const beforeStart = endsOn < member.startsOn;

    if (
      beforeStart &&
      await tx.chargeOrigin.count({
        where: {
          arenaId: actor.arenaId,
          kind: 'MEMBERSHIP',
          membershipId: id,
        },
      })
    ) {
      fail(409, 'Vínculo possui histórico de cobranças');
    }

    const row = await tx.associationMember.update({
      where: scoped(actor, id),

      data: beforeStart
        ? {
            canceledBeforeStart: true,
            endsOn: null,
          }
        : { endsOn },

      include: memberInclude,
    });

    await auditFinancialOperation(
      tx,
      actor,
      'CANCEL',
      'AssociationMember',
      id,
      data.reason
    );

    return memberJSON(row);
  });
}

export async function listMemberCharges(
  db,
  actor,
  id,
  input = {}
) {
  id = pathId(id);

  const context = await loadFinancialActor(
    db, actor, ['associations.read']
  );

  if (!context.permissions.includes('charges.read')) {
    fail(403, 'Acesso negado');
  }

  const { page } = parse(v.parseMemberChargeQuery, input);

  await getRecord(
    db.associationMember, actor, id, 'Vínculo'
  );

  const rows = await db.charge.findMany({
    where: {
      arenaId: actor.arenaId,
      originKind: 'MEMBERSHIP',
      origin: {
        membershipId: id,
      },
    },

    select: chargeSelect,

    orderBy: [
      { competenceDate: 'desc' },
      { id: 'desc' },
    ],

    ...paginationOptions(page),
  });

  return paginatedResult(
    rows.map(row => serializeCharge(row)),
    page,
    'charges'
  );
}

export async function cancelMembershipCharge(
  db,
  actor,
  memberId,
  chargeId,
  input
) {
  memberId = pathId(memberId);
  chargeId = pathId(chargeId);

  const data = parse(v.parseMembershipCancellation, input);

  return write(db, actor, async tx => {
    const context = await loadFinancialActor(
      tx, actor, ['charges.cancel']
    );

    if (!context.permissions.includes('charges.read')) {
      fail(403, 'Acesso negado');
    }

    const charge = await tx.charge.findFirst({
      where: {
        id: chargeId,
        arenaId: actor.arenaId,
        originKind: 'MEMBERSHIP',
        origin: {
          membershipId: memberId,
        },
      },
    });

    if (!charge) {
      fail(404, 'Mensalidade não encontrada');
    }

    const where = scoped(actor, chargeId);

    if (charge.status === 'CANCELED') {
      if (
        charge.cancelKey === data.cancelKey &&
        charge.canceledById === actor.userId &&
        charge.cancelReason === data.cancelReason
      ) {
        return serializeCharge(
          await tx.charge.findUniqueOrThrow({
            where,
            select: chargeSelect,
          })
        );
      }

      fail(409, 'Mensalidade já cancelada');
    }

    if (charge.version !== data.expectedVersion) {
      fail(409, 'Mensalidade alterada. Atualize os dados');
    }

    if (
      await tx.charge.findUnique({
        where: {
          arenaId_cancelKey: {
            arenaId: actor.arenaId,
            cancelKey: data.cancelKey,
          },
        },
        select: { id: true },
      })
    ) {
      fail(409, 'Chave de operação já utilizada');
    }

    if (
      await tx.paymentAllocation.count({
        where: {
          arenaId: actor.arenaId,
          chargeId,
        },
      })
    ) {
      fail(
        409,
        'Mensalidade com histórico de recebimentos não pode ser cancelada'
      );
    }

    const row = await tx.charge.update({
      where,

      data: {
        status: 'CANCELED',
        version: { increment: 1 },
        canceledAt: new Date(),
        canceledById: actor.userId,
        cancelReason: data.cancelReason,
        cancelKey: data.cancelKey,
      },

      select: chargeSelect,
    });

    await auditFinancialOperation(
      tx,
      actor,
      'CANCEL',
      'Charge',
      chargeId,
      data.cancelReason
    );

    return serializeCharge(row);
  });
}
