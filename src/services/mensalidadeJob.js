import {
  generateMembership,
} from './geracaoMensalidadeService.js';

import {
  todayBrazil,
} from '../utils/mensalidade.js';

export async function runMembershipGeneration(
  db,
  {
    logger = console,
    shouldStop = () => false,
    generate = generateMembership,
  } = {}
) {
  let cursor = null;

  const result = {
    processed: 0,
    generated: 0,
    failures: 0,
  };

  const today = todayBrazil();

  while (!shouldStop()) {
    const members = await db.associationMember.findMany({
      where: {
        canceledBeforeStart: false,
        startsOn: { lte: today },

        ...(cursor
          ? { id: { gt: cursor } }
          : {}),
      },

      orderBy: { id: 'asc' },

      select: {
        id: true,
        arenaId: true,
      },

      take: 50,
    });

    if (!members.length) break;

    for (const member of members) {
      if (shouldStop()) return result;

      try {
        result.generated += await generate(
          db,
          member.arenaId,
          member.id
        );
      } catch (error) {
        result.failures++;

        logger.error('Falha na geração de mensalidade', {
          arenaId: member.arenaId,
          memberId: member.id,
          code: error.code ?? 'ERROR',
        });
      }

      result.processed++;
    }

    cursor = members.at(-1).id;

    if (members.length < 50) break;
  }

  return result;
}

export function startMembershipGenerationJob(
  db,
  { logger = console } = {}
) {
  let stopped = false;
  let running = null;

  function tick() {
    if (stopped || running) return;

    running = runMembershipGeneration(db, {
      logger,
      shouldStop: () => stopped,
    })
      .catch(() => {
        logger.error('Falha na rotina de mensalidades');
      })
      .finally(() => {
        running = null;
      });
  }

  const timer = setInterval(tick, 60 * 1000);

  timer.unref();

  tick();

  return {
    async stop() {
      stopped = true;

      clearInterval(timer);

      if (running) await running;
    },
  };
}
