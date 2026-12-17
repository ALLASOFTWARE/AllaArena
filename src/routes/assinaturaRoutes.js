
import { Router } from 'express';

import {
  createAssinaturaController,
} from '../controllers/assinaturaController.js';

export function createAssinaturaRouter({
  database,
}) {
  const router = Router();

  const controller =
    createAssinaturaController({
      database,
    });

  router.get(
    '/arenas/:arenaId/subscriptions',
    controller.list
  );

  router.post(
    '/arenas/:arenaId/subscriptions',
    controller.create
  );

  router.patch(
    '/arenas/:arenaId/subscriptions/:id',
    controller.updateStatus
  );

  router.post(
    '/arenas/:arenaId/subscriptions/:id/replace',
    controller.replace
  );

  return router;
}
