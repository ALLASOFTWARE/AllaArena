import {
  createWhatsAppWebhookHandler,
} from './routes/whatsappWebhookRoutes.js';

import { createWhatsAppRouter } from './routes/whatsappRoutes.js';
import { createLessonsRouter } from './routes/aulaRoutes.js';
import { createAgendaRouter } from './routes/agendaRoutes.js';
import { createCourtsRouter } from './routes/quadraRoutes.js';
import { createDashboardRouter } from './routes/dashboardRoutes.js';

import express from 'express';
import cors from 'cors';

// Rotas existentes

import { createAuthRouter } from './routes/authRoutes.js';
import { createPlatformRouter } from './routes/plataformaRoutes.js';
import { createClientsRouter } from './routes/clienteRoutes.js';
import { createArenaAdminRouter } from './routes/arenaAdminRoutes.js';
import { createCashRouter, } from './routes/caixaRoutes.js';
import { createChargesRouter, } from './routes/cobrancaRoutes.js';
import { createPaymentsRouter } from './routes/pagamentoRoutes.js';
import { createPayablesRouter } from './routes/contaPagarRoutes.js';
import { createProductsRouter } from './routes/produtoRoutes.js';
import { createSalesRouter } from './routes/comandaRoutes.js';
import { createAssociationsRouter } from './routes/associacaoRoutes.js';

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

  // Financeiro — Controle de caixas

    app.use(
    '/cash',
    createCashRouter({
        config,
        database,
    })
    );

    // Financeiro — Contas a receber

    app.use(
    '/charges',
    createChargesRouter({
        config,
        database,
    })
    );

  app.use('/payments', createPaymentsRouter({ config, database }));
  app.use('/payables', createPayablesRouter({ config, database }));
  app.use('/products', createProductsRouter({ config, database }));
  app.use('/sales', createSalesRouter({ config, database }));
  app.use('/associations', createAssociationsRouter({ config, database }));

  // Tratamento de rotas inexistentes

  app.use('/dashboard', createDashboardRouter({ config, database }));

  app.use('/courts', createCourtsRouter({ config, database }));

  app.use('/agenda', createAgendaRouter({ config, database }));

  app.use('/lessons', createLessonsRouter({ config, database }));

  app.post(
    '/whatsapp/webhooks/:arenaId',
    createWhatsAppWebhookHandler({
      database,
      logger,
    })
  );

  app.use('/whatsapp', createWhatsAppRouter({
    config,
    database,
  }));

  app.use(notFound);

  // Tratamento centralizado de erros

  app.use(createErrorHandler(logger));

  return app;
}

