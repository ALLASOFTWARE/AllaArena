import {
  startWhatsAppJob,
} from './services/whatsappJob.js';

import { startMembershipGenerationJob } from './services/mensalidadeJob.js';
import 'dotenv/config';

import { createDatabase } from './config/database.js';
import { loadConfig } from './config/env.js';
import { createApp } from './app.js';

import {
  createLocalResetMailer,
} from './services/mailService.js';

import {
  cleanupExpiredAuthThrottles,
} from './services/authThrottleService.js';

import {
  startExpenseGenerationJob,
} from './services/recorrenciaDespesaJob.js';

let config;

try {
  config = loadConfig();
} catch (error) {
  console.error(`Configuração inválida: ${error.message}`);
  process.exit(1);
}

const database = createDatabase(config.databaseUrl);

const deliverReset = createLocalResetMailer({
  origin: config.corsOrigin,
});

const app = createApp({
  config,
  database,
  deliverReset,
});

let closing = false;
let recurrenceJob = null;
let membershipJob = null;
let whatsappJob = null;

const server = app.listen(
  config.port,
  '127.0.0.1',
  () => {
    console.log(`API local iniciada na porta ${config.port}`);

    if (!closing) {
      recurrenceJob = startExpenseGenerationJob(database);
      membershipJob = startMembershipGenerationJob(database);
      whatsappJob = startWhatsAppJob(database);
    }
  }
);

const cleanupTimer = setInterval(() => {
  void cleanupExpiredAuthThrottles(database)
    .catch(() => {
      console.error('Falha na limpeza de contadores expirados');
    });
}, 5 * 60 * 1000);

cleanupTimer.unref();

async function shutdown(exitCode = 0) {
  if (closing) return;

  closing = true;

  clearInterval(cleanupTimer);

  const timeout = setTimeout(() => {
    console.error('Tempo de encerramento excedido');
    process.exit(1);
  }, 60000);

  timeout.unref();

  try {
    await Promise.all([
      recurrenceJob?.stop(),
      membershipJob?.stop(),
      whatsappJob?.stop(),

      new Promise(resolve => {
        server.close(() => resolve());
      }),
    ]);

    await database.$disconnect();

    clearTimeout(timeout);

    process.exit(exitCode);
  } catch {
    console.error('Falha ao encerrar o servidor');
    process.exit(1);
  }
}

server.on('error', () => {
  console.error('Não foi possível iniciar o servidor');
  void shutdown(1);
});

process.on('SIGINT', () => {
  void shutdown();
});

process.on('SIGTERM', () => {
  void shutdown();
});