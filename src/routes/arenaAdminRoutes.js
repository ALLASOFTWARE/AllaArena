
import { Router } from 'express';

import {
  createArenaAdminAccess,
} from '../middlewares/arenaAdminAccess.js';

import {
  createArenaRouter,
} from './arenaRoutes.js';

import {
  createUsuarioRouter,
} from './usuarioRoutes.js';

import {
  createPermissaoRouter,
} from './permissaoRoutes.js';

import {
  createAuditoriaRouter,
} from './auditoriaRoutes.js';

export function createArenaAdminRouter({
  config,
  database,
}) {
  const router = Router();

  router.use(
    ...createArenaAdminAccess({
      config,
      database,
    })
  );

  router.use(
    createArenaRouter({ database })
  );

  router.use(
    createUsuarioRouter({ database })
  );

  router.use(
    createPermissaoRouter({ database })
  );

  router.use(
    createAuditoriaRouter({ database })
  );

  return router;
}
