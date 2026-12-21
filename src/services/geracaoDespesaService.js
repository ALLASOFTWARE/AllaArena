import {
  expenseGenerationHorizon,
  pendingExpenseOccurrences,
} from '../utils/recorrenciaDespesa.js';

import {
  parseChargeId,
} from '../validators/cobrancaValidator.js';

import {
  canOperateSubscription,
} from './assinaturaService.js';

function emptyResult() {
  return {
    generatedOccurrences: 0,
    generatedPayables: 0,
  };
}

async function auditAutomatic(tx, arenaId, entity, entityId) {
  await tx.auditEvent.create({
    data: {
      arenaId,
      systemActor: 'EXPENSE_RECURRENCE',
      action: 'CREATE',
      entity,
      entityId,
      reason: 'Geração automática de despesa recorrente',
    },
  });
}

// Uso interno do servidor. Não expor diretamente em rotas HTTP.
export async function generateExpenseRule(
  db,
  inputArenaId,
  inputRuleId
) {
  const arenaId = parseChargeId(inputArenaId);
  const ruleId = parseChargeId(inputRuleId);

  return db.$transaction(async tx => {
    // Compartilha o mesmo bloqueio das operações financeiras.
    const [arena] = await tx.$queryRaw`
      SELECT "active"
      FROM "Arena"
      WHERE "id" = ${arenaId}::uuid
      FOR UPDATE
    `;

    if (!arena?.active) {
      return emptyResult();
    }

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
      return emptyResult();
    }

    const rule = await tx.expenseRule.findUnique({
      where: {
        arenaId_id: {
          arenaId,
          id: ruleId,
        },
      },

      include: {
        pauses: {
          select: {
            pausedOn: true,
            resumedOn: true,
          },
        },
      },
    });

    if (!rule?.active) {
      return emptyResult();
    }

    const [clock] = await tx.$queryRaw`
      SELECT
        (clock_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date
        AS "today"
    `;

    const horizon = expenseGenerationHorizon(clock.today);

    // Competências existentes permanecem ocupadas, inclusive
    // quando foram ignoradas ou tiveram a conta cancelada.
    const existing = await tx.expenseOccurrence.findMany({
      where: {
        arenaId,
        ruleId,
      },

      select: {
        competenceDate: true,
      },
    });

    const periods = pendingExpenseOccurrences(
      rule,
      horizon,
      {
        occupied: existing.map(
          item => item.competenceDate
        ),
        pauses: rule.pauses,
        limit: 50,
      }
    );

    const result = emptyResult();

    for (const period of periods) {
      const occurrence = await tx.expenseOccurrence.create({
        data: {
          arenaId,
          ruleId,

          categoryId: rule.categoryId,
          description: rule.description,
          beneficiary: rule.beneficiary,

          mode: rule.mode,
          expectedAmount: rule.fixedAmount,

          competenceDate: period.competenceDate,
          scheduledDue: period.scheduledDue,
        },
      });

      await auditAutomatic(
        tx,
        arenaId,
        'ExpenseOccurrence',
        occurrence.id
      );

      result.generatedOccurrences++;

      // Variável cria apenas lembrete.
      if (rule.mode === 'VARIABLE') {
        continue;
      }

      // Fixa cria a obrigação na mesma transação.
      const payable = await tx.payable.create({
        data: {
          arenaId,
          categoryId: occurrence.categoryId,
          occurrenceId: occurrence.id,

          createdById: null,

          description: occurrence.description,
          beneficiary: occurrence.beneficiary,

          amount: occurrence.expectedAmount,
          competenceDate: occurrence.competenceDate,
          dueDate: occurrence.scheduledDue,

          operationKey: `recurrence_${occurrence.id}`,
        },
      });

      await auditAutomatic(
        tx,
        arenaId,
        'Payable',
        payable.id
      );

      result.generatedPayables++;
    }

    return result;
  }, {
    isolationLevel: 'ReadCommitted',
    timeout: 30000,
    maxWait: 10000,
  });
}