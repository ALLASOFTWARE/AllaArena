
import { Router } from 'express';

import {
  noStore,
} from '../middlewares/security.js';

import {
  createPlatformAuthMiddleware,
} from '../middlewares/authPlataforma.js';

import {
  createPlatformCsrfMiddleware,
} from '../middlewares/csrfPlataforma.js';

import {
  createPlatformAuthRouters,
} from './plataformaAuthRoutes.js';

import {
  createPlataformaArenaRouter,
} from './plataformaArenaRoutes.js';

import {
  createPlanoRouter,
} from './planoRoutes.js';

import {
  createAssinaturaRouter,
} from './assinaturaRoutes.js';

import {
  createPlataformaAuditoriaRouter,
} from './plataformaAuditoriaRoutes.js';

export function createPlatformRouter({
  config,
  database,
  deliverReset,
  logger = console,
}) {
  const router = Router();

  const {
    publicRouter,
    privateRouter,
  } = createPlatformAuthRouters({
    config,
    database,
    deliverReset,
    logger,
  });

  router.use(noStore);

  // Rotas públicas.
  router.use(publicRouter);

  // Todas as rotas seguintes exigem
  // autenticação da plataforma.
  router.use(
    createPlatformAuthMiddleware({
      database,
    })
  );

  router.use(
    createPlatformCsrfMiddleware({
      config,
    })
  );

  // Rotas protegidas.
  router.use(privateRouter);

  router.use(
    createPlataformaArenaRouter({
      database,
    })
  );

  router.use(
    createPlanoRouter({
      database,
    })
  );

  router.use(
    createAssinaturaRouter({
      database,
    })
  );

  router.use(
    createPlataformaAuditoriaRouter({
      database,
    })
  );

  return router;
}
