
import { Router } from 'express';

import {
  createArenaController,
} from '../controllers/arenaController.js';

import {
  permitirPermissao,
} from '../middlewares/permitirPermissao.js';

export function createArenaRouter({
  database,
}) {
  const router = Router();

  const controller = createArenaController({
    database,
  });

  router.get(
    '/arena',
    permitirPermissao('arena.read'),
    controller.get
  );

  router.patch(
    '/arena',
    permitirPermissao('arena.edit'),
    controller.update
  );

  return router;
}
