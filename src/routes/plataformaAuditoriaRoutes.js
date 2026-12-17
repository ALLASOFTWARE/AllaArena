
import { Router } from 'express';

import {
  createPlataformaAuditoriaController,
} from '../controllers/plataformaAuditoriaController.js';

export function createPlataformaAuditoriaRouter({
  database,
}) {
  const router = Router();

  const controller =
    createPlataformaAuditoriaController({
      database,
    });

  router.get('/audit', controller.list);

  return router;
}
