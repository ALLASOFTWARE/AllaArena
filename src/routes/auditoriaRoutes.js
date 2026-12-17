
import { Router } from 'express';

import {
  createAuditoriaController,
} from '../controllers/auditoriaController.js';

import {
  permitirPermissao,
} from '../middlewares/permitirPermissao.js';

export function createAuditoriaRouter({
  database,
}) {
  const router = Router();

  const controller =
    createAuditoriaController({
      database,
    });

  router.get(
    '/audit',
    permitirPermissao('audit.read'),
    controller.list
  );

  return router;
}
