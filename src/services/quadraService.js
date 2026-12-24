import { todayBrazil } from '../utils/mensalidade.js';
import {
  loadFinancialActor,
  withFinancialTransaction,
  auditFinancialOperation,
} from './financeiroAccessService.js';

import {
  requireOperationalSubscription,
} from './assinaturaService.js';

import {
  parseCourt,
  parseCourtQuery,
} from '../validators/quadraValidator.js';

import {
  isValidId,
} from '../validators/commonValidator.js';

import {
  paginationOptions,
  paginatedResult,
} from '../utils/pagination.js';

export class CourtError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function fail(status, message) {
  throw new CourtError(status, message);
}

function parse(parser, ...args) {
  try {
    return parser(...args);
  } catch (error) {
    fail(400, error.message);
  }
}

function serialize(row) {
  return {
    ...row,
    hourlyRate: row.hourlyRate.toFixed(2),
  };
}

async function write(db, actor, callback) {
  return withFinancialTransaction(
    db,
    actor,
    ['courts.manage'],
    async (tx, context) => {
      if (!context.permissions.includes('courts.read')) {
        fail(403, 'Acesso negado');
      }

      const subscription =
        await requireOperationalSubscription(
          tx,
          actor.arenaId
        );

      return callback(tx, subscription);
    }
  );
}

async function requireCapacity(tx, actor, subscription) {
  const count = await tx.court.count({
    where: {
      arenaId: actor.arenaId,
      active: true,
    },
  });

  if (count >= subscription.version.courtLimit) {
    fail(409, 'Limite de quadras do plano atingido');
  }
}

async function requireUniqueName(tx, actor, name, id) {
  const existing = await tx.court.findFirst({
    where: {
      arenaId: actor.arenaId,
      name: {
        equals: name,
        mode: 'insensitive',
      },
      ...(id ? { id: { not: id } } : {}),
    },
  });

  if (existing) {
    fail(409, 'Já existe uma quadra com esse nome');
  }
}

export async function listCourts(db, actor, input = {}) {
  await loadFinancialActor(db, actor, ['courts.read']);

  const q = parse(parseCourtQuery, input);

  const rows = await db.court.findMany({
    where: {
      arenaId: actor.arenaId,

      ...(q.status === 'ALL'
        ? {}
        : { active: q.status === 'ACTIVE' }),

      ...(q.search
        ? {
            name: {
              contains: q.search,
              mode: 'insensitive',
            },
          }
        : {}),
    },
    orderBy: [
      { name: 'asc' },
      { id: 'asc' },
    ],
    ...paginationOptions(q.page),
  });

  return paginatedResult(
    rows.map(serialize),
    q.page,
    'courts'
  );
}

export async function createCourt(db, actor, input) {
  const data = parse(parseCourt, input);

  return write(db, actor, async (tx, subscription) => {
    await requireCapacity(tx, actor, subscription);

    await requireUniqueName(
      tx,
      actor,
      data.name
    );

    const row = await tx.court.create({
      data: {
        ...data,
        arenaId: actor.arenaId,
      },
    });

    await auditFinancialOperation(
      tx,
      actor,
      'CREATE',
      'Court',
      row.id
    );

    return serialize(row);
  });
}

export async function updateCourt(db, actor, id, input) {
  if (!isValidId(id)) {
    fail(404, 'Quadra não encontrada');
  }

  const {
    expectedUpdatedAt,
    ...data
  } = parse(parseCourt, input, true);

  return write(db, actor, async (tx, subscription) => {
    const where = {
      arenaId_id: {
        arenaId: actor.arenaId,
        id,
      },
    };

    const previous = await tx.court.findUnique({ where });

    if (!previous) {
      fail(404, 'Quadra não encontrada');
    }

    if (
      previous.updatedAt.toISOString() !== expectedUpdatedAt
    ) {
      fail(409, 'Quadra alterada. Atualize os dados');
    }

    if (!previous.active && data.active) {
      await requireCapacity(tx, actor, subscription);
    }

    if (previous.active && !data.active) {
      const lessons = await tx.lessonSchedule.count({
        where: {
          arenaId: actor.arenaId,
          courtId: id,
          canceledBeforeStart: false,
          OR: [
            { endsOn: null },
            { endsOn: { gte: todayBrazil() } },
          ],
        },
      });

      if (lessons) {
        fail(409, 'A quadra possui horários de aulas vigentes ou futuros');
      }

      const reservations = await tx.courtReservation.count({
        where: {
          arenaId: actor.arenaId,
          courtId: id,
          canceledAt: null,
          date: { gte: todayBrazil() },
        },
      });

      if (reservations) {
        fail(409, 'A quadra possui reservas futuras');
      }

      const groups = await tx.associationGroup.count({
        where: {
          arenaId: actor.arenaId,
          courtId: id,
          active: true,
        },
      });

      if (groups) {
        fail(
          409,
          'Desvincule os grupos ativos antes de inativar a quadra'
        );
      }
    }

    await requireUniqueName(
      tx,
      actor,
      data.name,
      id
    );

    const row = await tx.court.update({
      where,
      data,
    });

    await auditFinancialOperation(
      tx,
      actor,
      'UPDATE',
      'Court',
      id
    );

    return serialize(row);
  });
}
