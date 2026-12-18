import { Router } from 'express';

import {
  createCobrancaController,
} from '../controllers/cobrancaController.js';

import {
  createArenaAdminAccess,
} from '../middlewares/arenaAdminAccess.js';

import {
  permitirPermissao,
} from '../middlewares/permitirPermissao.js';

export function createChargesRouter({
  config,
  database,
}) {
  const router = Router();

  const controller =
    createCobrancaController({
      database,
    });

  router.use(
    createArenaAdminAccess({
      config,
      database,
    })
  );

  // Resumo financeiro

  router.get(
    '/summary',

    permitirPermissao('charges.read'),

    controller.summary
  );

  // Listagem de cobranças

  router.get(
    '/',

    permitirPermissao('charges.read'),

    controller.list
  );

  // Consulta individual

  router.get(
    '/:id',

    permitirPermissao('charges.read'),

    controller.get
  );

  // Nova cobrança

  router.post(
    '/',

    permitirPermissao('charges.create'),

    controller.create
  );

  // Cancelamento

  router.post(
    '/:id/cancel',

    permitirPermissao('charges.cancel'),

    controller.cancel
  );

  return router;
}