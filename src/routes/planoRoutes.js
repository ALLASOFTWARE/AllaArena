
import { Router } from 'express';

import {
  createPlanoController,
} from '../controllers/planoController.js';

export function createPlanoRouter({
  database,
}) {
  const router = Router();

  const controller = createPlanoController({
    database,
  });

  router.get('/plans', controller.list);

  router.post('/plans', controller.create);

  router.post(
    '/plans/:id/versions',
    controller.createVersion
  );

  router.patch(
    '/plans/:id',
    controller.update
  );

  return router;
}
