import {
  parseExpenseRuleCreate,
  parseExpenseRuleUpdate,
  parseExpenseRuleStatus,
  parseExpenseRuleQuery,
} from '../validators/recorrenciaDespesaValidator.js';

import { parseChargeId } from '../validators/cobrancaValidator.js';

import {
  paginationOptions,
  paginatedResult,
} from '../utils/pagination.js';

import {
  loadFinancialActor,
  withFinancialTransaction,
  auditFinancialOperation,
} from './financeiroAccessService.js';

import {
  requireOperationalSubscription,
} from './assinaturaService.js';

const MANAGE = 'expenses.recurring.manage';

const scoped = (actor, id) => ({
  arenaId_id: {
    arenaId: actor.arenaId,
    id,
  },
});

const include = {
  category: {
    select: {
      id: true,
      name: true,
      active: true,
    },
  },

  _count: {
    select: {
      occurrences: true,
    },
  },
};

function serialize(record) {
  return {
    ...record,
    fixedAmount: record.fixedAmount == null
      ? null
      : record.fixedAmount.toFixed(2),
  };
}

async function loadRule(db, actor, id) {
  const record = await db.expenseRule.findUnique({
    where: scoped(actor, id),
    include,
  });

  if (!record) {
    throw new Error('Recorrência não encontrada');
  }

  return record;
}

async function validateCategory(db, actor, id) {
  const category = await db.expenseCategory.findUnique({
    where: scoped(actor, id),
  });

  if (!category) {
    throw new Error('Categoria de despesa não encontrada');
  }

  if (!category.active) {
    throw new Error('Categoria de despesa inativa');
  }
}

function sameDate(first, second) {
  return (first?.getTime() ?? null) ===
    (second?.getTime() ?? null);
}

function sameCreate(record, actor, data) {
  return (
    record.createdById === actor.userId &&
    record.categoryId === data.categoryId &&
    record.description === data.description &&
    record.beneficiary === data.beneficiary &&
    record.mode === data.mode &&
    record.frequency === data.frequency &&
    record.anchorDay === data.anchorDay &&
    (record.fixedAmount?.toFixed(2) ?? null) ===
      data.fixedAmount &&
    sameDate(record.firstDueDate, data.firstDueDate) &&
    sameDate(record.endDate, data.endDate)
  );
}

// Listar recorrências.

export async function listExpenseRules(
  db,
  actor,
  input = {}
) {
  const q = parseExpenseRuleQuery(input);

  await loadFinancialActor(db, actor, ['payables.read']);

  const records = await db.expenseRule.findMany({
    where: {
      arenaId: actor.arenaId,

      ...(q.status === 'ALL'
        ? {}
        : { active: q.status === 'ACTIVE' }),

      ...(q.search ? {
        OR: [
          {
            description: {
              contains: q.search,
              mode: 'insensitive',
            },
          },
          {
            beneficiary: {
              contains: q.search,
              mode: 'insensitive',
            },
          },
        ],
      } : {}),
    },

    include,

    orderBy: [
      { description: 'asc' },
      { id: 'asc' },
    ],

    ...paginationOptions(q.page),
  });

  return paginatedResult(
    records.map(serialize),
    q.page,
    'rules'
  );
}

// Consultar recorrência individual.

export async function getExpenseRule(db, actor, inputId) {
  const id = parseChargeId(inputId);

  await loadFinancialActor(db, actor, ['payables.read']);

  return serialize(await loadRule(db, actor, id));
}

// Cadastrar recorrência.

export async function createExpenseRule(db, actor, input) {
  const data = parseExpenseRuleCreate(input);

  return withFinancialTransaction(
    db,
    actor,
    [MANAGE],
    async tx => {
      const previous = await tx.expenseRule.findUnique({
        where: {
          arenaId_operationKey: {
            arenaId: actor.arenaId,
            operationKey: data.operationKey,
          },
        },
        include,
      });

      if (previous) {
        if (!sameCreate(previous, actor, data)) {
          throw new Error('Chave de operação já utilizada');
        }

        return serialize(previous);
      }

      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      await validateCategory(tx, actor, data.categoryId);

      const record = await tx.expenseRule.create({
        data: {
          ...data,
          arenaId: actor.arenaId,
          createdById: actor.userId,
        },

        include,
      });

      await auditFinancialOperation(
        tx,
        actor,
        'CREATE',
        'ExpenseRule',
        record.id
      );

      return serialize(record);
    }
  );
}

// Editar recorrência.

export async function updateExpenseRule(
  db,
  actor,
  inputId,
  input
) {
  const id = parseChargeId(inputId);

  const {
    expectedUpdatedAt,
    ...data
  } = parseExpenseRuleUpdate(input);

  return withFinancialTransaction(
    db,
    actor,
    [MANAGE],
    async tx => {
      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      const current = await loadRule(tx, actor, id);

      if (
        current.updatedAt.toISOString() !==
        expectedUpdatedAt
      ) {
        throw new Error(
          'Recorrência alterada. Atualize os dados'
        );
      }

      const calendarChanged =
        current.frequency !== data.frequency ||
        current.anchorDay !== data.anchorDay ||
        !sameDate(
          current.firstDueDate,
          data.firstDueDate
        );

      if (
        calendarChanged &&
        current._count.occurrences > 0
      ) {
        throw new Error(
          'Recorrência com histórico exige nova série para alterar calendário'
        );
      }

      if (current.categoryId !== data.categoryId) {
        await validateCategory(
          tx,
          actor,
          data.categoryId
        );
      }

      const record = await tx.expenseRule.update({
        where: scoped(actor, id),

        data: {
          ...data,

          updatedAt: new Date(Math.max(
            Date.now(),
            current.updatedAt.getTime() + 1
          )),
        },

        include,
      });

      await auditFinancialOperation(
        tx,
        actor,
        'UPDATE',
        'ExpenseRule',
        id
      );

      return serialize(record);
    }
  );
}

// Alterar situação da recorrência.

export async function setExpenseRuleStatus(
  db,
  actor,
  inputId,
  input
) {
  const id = parseChargeId(inputId);

  const data = parseExpenseRuleStatus(input);

  return withFinancialTransaction(
    db,
    actor,
    [MANAGE],
    async tx => {
      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      const current = await loadRule(tx, actor, id);

      if (
        current.updatedAt.toISOString() !==
        data.expectedUpdatedAt
      ) {
        throw new Error(
          'Recorrência alterada. Atualize os dados'
        );
      }

      if (current.active === data.active) {
        return serialize(current);
      }
        const [clock] = await tx.$queryRaw`
          SELECT
            (clock_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date
            AS "today"
        `;

        if (data.active) {

          const pause = await tx.expenseRulePause.findFirst({
            where: {
              arenaId: actor.arenaId,
              ruleId: id,
              resumedOn: null,
            },
          });

          if (!pause) {
            throw new Error('Período de inatividade não encontrado');
          }

          await tx.expenseRulePause.update({
            where: scoped(actor, pause.id),

            data: {
              resumedOn: clock.today,
            },
          });
        } else {
          await tx.expenseRulePause.create({
            data: {
              arenaId: actor.arenaId,
              ruleId: id,
              pausedOn: clock.today,
            },
          });
        }

      const record = await tx.expenseRule.update({
        where: scoped(actor, id),

        data: {
          active: data.active,

          updatedAt: new Date(Math.max(
            Date.now(),
            current.updatedAt.getTime() + 1
          )),
        },

        include,
      });

      await auditFinancialOperation(
        tx,
        actor,
        'UPDATE',
        'ExpenseRule',
        id,
        data.active
          ? 'Recorrência reativada'
          : 'Recorrência inativada'
      );

      return serialize(record);
    }
  );
}
export function expenseGenerationHorizon(today) {
  const date = civilDate(today);

  return dateAt(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 7
  );
}

export function pendingExpenseOccurrences(
  rule,
  throughDate,
  {
    occupied = [],
    pauses = [],
    limit = 50,
  } = {}
) {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    throw new Error('Limite de geração inválido');
  }

  if (!rule.active) return [];

  const horizon = civilDate(throughDate);

  const existing = new Set(
    occupied.map(value => civilDate(value).getTime())
  );

  const intervals = pauses.map(pause => ({
    start: civilDate(pause.pausedOn),
    end: pause.resumedOn == null
      ? null
      : civilDate(pause.resumedOn),
  }));

  const results = [];

  for (let index = 0; results.length < limit; index++) {
    const occurrence = expenseOccurrenceAt(rule, index);

    if (!occurrence || occurrence.scheduledDue > horizon) {
      break;
    }

    if (existing.has(occurrence.competenceDate.getTime())) {
      continue;
    }

    const paused = intervals.some(interval =>
      occurrence.scheduledDue >= interval.start &&
      (
        interval.end == null ||
        occurrence.scheduledDue < interval.end
      )
    );

    if (paused) continue;

    results.push(occurrence);
  }

  return results;
}