import {
  generateExpenseRule,
} from './geracaoDespesaService.js';

const INTERVAL_MS = 60 * 60 * 1000;

export async function runExpenseGeneration(
  db,
  {
    logger = console,
    shouldStop = () => false,
    generateRule = generateExpenseRule,
  } = {}
) {
  const result = {
    processedRules: 0,
    generatedOccurrences: 0,
    generatedPayables: 0,
    failures: 0,
  };

  let lastId = null;

  while (!shouldStop()) {
    const rules = await db.expenseRule.findMany({
      where: {
        active: true,

        ...(lastId
          ? { id: { gt: lastId } }
          : {}),
      },

      orderBy: {
        id: 'asc',
      },

      select: {
        id: true,
        arenaId: true,
      },

      take: 50,
    });

    if (!rules.length) break;

    for (const rule of rules) {
      if (shouldStop()) return result;

      try {
        const generated = await generateRule(
          db,
          rule.arenaId,
          rule.id
        );

        result.generatedOccurrences += generated.generatedOccurrences;
        result.generatedPayables += generated.generatedPayables;
      } catch (error) {
        result.failures++;

        logger.error(
          'Falha na geração de recorrência',
          {
            arenaId: rule.arenaId,
            ruleId: rule.id,
            code: error.code ?? 'ERROR',
          }
        );
      }

      result.processedRules++;
    }

    lastId = rules.at(-1).id;

    if (rules.length < 50) break;
  }

  return result;
}

export function startExpenseGenerationJob(
  db,
  { logger = console } = {}
) {
  let stopped = false;
  let running = null;

  function tick() {
    if (stopped || running) return;

    running = runExpenseGeneration(db, {
      logger,
      shouldStop: () => stopped,
    })
      .catch(() => {
        logger.error('Falha na rotina de despesas recorrentes');
      })
      .finally(() => {
        running = null;
      });
  }

  const timer = setInterval(tick, INTERVAL_MS);

  timer.unref();

  // Primeira execução ao iniciar a rotina.
  tick();

  return {
    async stop() {
      stopped = true;

      clearInterval(timer);

      if (running) {
        await running;
      }
    },
  };
}