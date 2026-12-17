
import express from 'express';
import cors from 'cors';

// Rotas existentes

import { createAuthRouter } from './routes/authRoutes.js';
import { createPlatformRouter } from './routes/plataformaRoutes.js';
import { createClientsRouter } from './routes/clienteRoutes.js';
import { createArenaAdminRouter } from './routes/arenaAdminRoutes.js';
// Rotas reorganizadas

import {
  createHealthRouter,
} from './routes/healthRoutes.js';

// Middlewares

import {
  notFound,
} from './middlewares/notFound.js';

import {
  createErrorHandler,
} from './middlewares/errorHandler.js';

export function createApp({
  config,
  database,
  logger = console,
  deliverReset,
}) {
  const app = express();

  // Segurança e configurações

  app.disable('x-powered-by');

  app.use(
    cors({
      origin: config.corsOrigin,
      credentials: true,
    })
  );

  app.use(
    express.json({
      limit: '16kb',
    })
  );

  // Saúde da aplicação

  app.use(
    '/health',
    createHealthRouter({
      database,
      logger,
    })
  );

  // Autenticação operacional

  app.use(
    '/auth',
    createAuthRouter({
      config,
      database,
      deliverReset,
      logger,
    })
  );

  // Plataforma SaaS

  app.use(
    '/platform',
    createPlatformRouter({
      config,
      database,
      deliverReset,
      logger,
    })
  );

  // Clientes

  app.use(
    '/clients',
    createClientsRouter({
      config,
      database,
    })
  );

  // Administração da arena

  app.use(
    '/arena-admin',
    createArenaAdminRouter({
      config,
      database,
    })
  );

  // Tratamento de rotas inexistentes

  app.use(notFound);

  // Tratamento centralizado de erros

  app.use(createErrorHandler(logger));

  return app;
}

