import {
  generateMonthlyWhatsAppReminders,
} from './whatsappMonthlyService.js';

import {
  generateWhatsAppNotifications,
} from './whatsappNotificationsService.js';

import {
  generateWhatsAppBirthdays,
} from './whatsappBirthdayService.js';

import {
  recoverExpiredWhatsAppClaims,
} from './whatsappQueueService.js';

import {
  processNextWhatsAppMessage,
} from './whatsappDeliveryService.js';

import {
  createEvolutionTransport,
} from './evolutionAdapter.js';

import {
  canOperateSubscription,
} from './assinaturaService.js';

export async function runWhatsAppCycle(
  db,
  {
    transport,
    logger = console,
    shouldStop = () => false,
    clock = () => new Date(),
  } = {}
) {
  if (
    typeof transport?.verifyTemplate !== 'function' ||
    typeof transport?.sendTemplate !== 'function'
  ) {
    throw new Error('Transporte WhatsApp não configurado');
  }

  const result = {
    arenas: 0,
    queued: 0,
    processed: 0,
    recovered: 0,
    failures: 0,
  };

  let cursor = null;

  while (!shouldStop()) {
    const connections = await db.whatsAppConnection.findMany({
      where: {
        ...(cursor
          ? { arenaId: { gt: cursor } }
          : {}),
      },

      select: {
        arenaId: true,
        active: true,
        automationEnabled: true,
        automationStartedAt: true,
        status: true,
      },

      orderBy: { arenaId: 'asc' },
      take: 25,
    });

    if (!connections.length) break;

    for (const connection of connections) {
      if (shouldStop()) return result;

      const { arenaId } = connection;

      try {
        // Recuperação inclusive de conexões desativadas.

        result.recovered +=
          await recoverExpiredWhatsAppClaims(
            db, arenaId, clock()
          );

        if (
          !connection.active ||
          !connection.automationEnabled ||
          !connection.automationStartedAt ||
          connection.status !== 'CONNECTED'
        ) {
          continue;
        }

        const arena = await db.arena.findUnique({
          where: { id: arenaId },
          select: { active: true },
        });

        if (!arena?.active) continue;

        const subscription = await db.subscription.findFirst({
          where: {
            arenaId,
            endedAt: null,
          },
          include: { version: true },
        });

        if (!canOperateSubscription(subscription)) {
          continue;
        }

        result.arenas++;

        for (const generate of [
          generateMonthlyWhatsAppReminders,
          generateWhatsAppNotifications,
          generateWhatsAppBirthdays,
        ]) {
          if (shouldStop()) return result;

          const generated = await generate(
            db, arenaId, clock()
          );

          result.queued += generated.queued;
        }

        // Processamento limitado por arena a cada ciclo.

        for (let i = 0; i < 5; i++) {
          if (shouldStop()) return result;

          const outcome = await processNextWhatsAppMessage(
            db, arenaId, { transport, clock }
          );

          if (!outcome.processed) break;

          result.processed++;

          if (!outcome.persisted) {
            result.failures++;
          }
        }

      } catch {
        result.failures++;

        // Não registrar payload, telefone, token
        // nem respostas do provedor nos logs.

        logger.error(
          'Falha no processamento do WhatsApp',
          { arenaId }
        );
      }
    }

    cursor = connections.at(-1).arenaId;

    if (connections.length < 25) break;
  }

  return result;
}

export function startWhatsAppJob(
  db,
  {
    env = process.env,
    logger = console,
  } = {}
) {
  // Bloqueio global. Nenhuma execução real em testes.

  if (
    env.NODE_ENV === 'test' ||
    env.WHATSAPP_DELIVERY_ENABLED !== 'true' ||
    env.EVOLUTION_DELIVERY_HOMOLOGATED !== 'true'
  ) {
    return null;
  }

  const transport = createEvolutionTransport({ env });

  let stopped = false;
  let running = null;

  function tick() {
    if (stopped || running) return;

    running = runWhatsAppCycle(db, {
      transport,
      logger,
      shouldStop: () => stopped,
    })
      .catch(() => {
        logger.error('Falha na rotina do WhatsApp');
      })
      .finally(() => {
        running = null;
      });
  }

  const timer = setInterval(tick, 60000);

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
