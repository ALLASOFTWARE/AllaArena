
import { Router } from 'express';

import {
  createPlataformaArenaController,
} from '../controllers/plataformaArenaController.js';

export function createPlataformaArenaRouter({
  database,
}) {
  const router = Router();

  const controller =
    createPlataformaArenaController({
      database,
    });

  router.get('/arenas', controller.list);

  router.post('/arenas', controller.create);

  router.patch(
    '/arenas/:id',
    controller.update
  );

  return router;
}
