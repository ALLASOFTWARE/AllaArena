import express from 'express';
import cors from 'cors';

export function createApp({ config, database, logger = console }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '16kb' }));
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/health/database', async (_req, res) => {
    try {
      await database.$queryRaw`SELECT 1`;
      res.json({ status: 'ok' });
    } catch {
      logger.error('Falha na verificação do banco');
      res.status(503).json({ status: 'unavailable' });
    }
  });
  app.use((_req, res) => res.status(404).json({ error: 'Rota não encontrada' }));
  app.use((error, _req, res, _next) => {
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Conteúdo excede o limite' });
    logger.error('Erro interno da aplicação');
    return res.status(500).json({ error: 'Erro interno' });
  });
  return app;
}
