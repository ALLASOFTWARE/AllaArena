import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { loadConfig } from './config/env.js';
import { createApp } from './app.js';
import { createLocalResetMailer } from './services/mailService.js';
import { cleanupExpiredAuthThrottles } from './services/authThrottleService.js';

let config;
try { config = loadConfig(); } catch (error) {
  console.error(`Configuração inválida: ${error.message}`);
  process.exit(1);
}
const database = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) });
const deliverReset = createLocalResetMailer({ origin: config.corsOrigin });
const app = createApp({ config, database, deliverReset });
const server = app.listen(config.port, '127.0.0.1', () => console.log(`API local iniciada na porta ${config.port}`));
const cleanupTimer = setInterval(() => {
  void cleanupExpiredAuthThrottles(database).catch(() => console.error('Falha na limpeza de contadores expirados'));
}, 5 * 60 * 1000);
cleanupTimer.unref();
let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  clearInterval(cleanupTimer);
  server.close(async () => {
    try { await database.$disconnect(); process.exit(0); }
    catch { console.error('Falha ao encerrar banco'); process.exit(1); }
  });
  setTimeout(() => { console.error('Tempo de encerramento excedido'); process.exit(1); }, 10000).unref();
}
server.on('error', () => { console.error('Não foi possível iniciar o servidor'); void database.$disconnect().finally(() => process.exit(1)); });
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
