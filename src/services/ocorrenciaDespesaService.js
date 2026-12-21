import {
  parseExpenseOccurrenceQuery,
  parseExpenseOccurrenceConfirm,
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

  rule: {
    select: {
      id: true,
      description: true,
      active: true,
    },
  },

  payable: {
    select: {
      id: true,
      status: true,
      amount: true,
      operationKey: true,
      createdById: true,
    },
  },
};

function serialize(record) {
  const status = record.skippedAt
    ? 'SKIPPED'
    : record.payable
      ? 'GENERATED'
      : 'PENDING';

  return {
    ...record,

    status,

    expectedAmount: record.expectedAmount?.toFixed(2) ?? null,

    payable: record.payable
      ? {
          id: record.payable.id,
          status: record.payable.status,
          amount: record.payable.amount.toFixed(2),
        }
      : null,
  };
}

async function loadOccurrence(db, actor, id) {
  const record = await db.expenseOccurrence.findUnique({
    where: scoped(actor, id),
    include,
  });

  if (!record) {
    throw new Error('Ocorrência de despesa não encontrada');
  }

  return record;
}

// Listar lembretes e ocorrências anteriores.
export async function listExpenseOccurrences(
  db,
  actor,
  input = {}
) {
  const q = parseExpenseOccurrenceQuery(input);

  await loadFinancialActor(db, actor, ['payables.read']);

  const where = {
    arenaId: actor.arenaId,

    ...(q.ruleId
      ? { ruleId: q.ruleId }
      : {}),
  };

  if (q.status === 'PENDING') {
    where.mode = 'VARIABLE';
    where.skippedAt = null;
    where.payable = { is: null };
  }

  if (q.status === 'GENERATED') {
    where.payable = { isNot: null };
  }

  if (q.status === 'SKIPPED') {
    where.skippedAt = { not: null };
  }

  const records = await db.expenseOccurrence.findMany({
    where,

    include,

    orderBy: [
      { scheduledDue: 'asc' },
      { id: 'asc' },
    ],

    ...paginationOptions(q.page),
  });

  return paginatedResult(
    records.map(serialize),
    q.page,
    'occurrences'
  );
}

// Informar o valor real de uma despesa variável.
export async function confirmExpenseOccurrence(
  db,
  actor,
  inputId,
  input
) {
  const id = parseChargeId(inputId);

  const data = parseExpenseOccurrenceConfirm(input);

  return withFinancialTransaction(
    db,
    actor,
    ['expenses.recurring.manage'],
    async tx => {
      const occurrence = await loadOccurrence(tx, actor, id);

      const previous = await tx.payable.findUnique({
        where: {
          arenaId_operationKey: {
            arenaId: actor.arenaId,
            operationKey: data.operationKey,
          },
        },
      });

      // Permite reenvio idempotente.
      if (previous) {
        if (
          previous.occurrenceId !== id ||
          previous.createdById !== actor.userId ||
          previous.amount.toFixed(2) !== data.amount
        ) {
          throw new Error('Chave de operação já utilizada');
        }

        return serialize(occurrence);
      }

      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      if (occurrence.mode !== 'VARIABLE') {
        throw new Error('Ocorrência não é variável');
      }

      if (occurrence.skippedAt) {
        throw new Error('Ocorrência já dispensada');
      }

      if (occurrence.payable) {
        throw new Error('Ocorrência já confirmada');
      }

      const payable = await tx.payable.create({
        data: {
          arenaId: actor.arenaId,
          occurrenceId: occurrence.id,
          categoryId: occurrence.categoryId,
          createdById: actor.userId,

          description: occurrence.description,
          beneficiary: occurrence.beneficiary,

          amount: data.amount,
          competenceDate: occurrence.competenceDate,
          dueDate: occurrence.scheduledDue,

          operationKey: data.operationKey,
        },
      });

      await auditFinancialOperation(
        tx,
        actor,
        'CREATE',
        'Payable',
        payable.id
      );

      return serialize(
        await loadOccurrence(tx, actor, id)
      );
    }
  );
}