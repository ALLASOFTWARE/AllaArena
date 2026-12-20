import { Router } from 'express';

import {
  createPagamentoController,
} from '../controllers/pagamentoController.js';

import {
  createArenaAdminAccess,
} from '../middlewares/arenaAdminAccess.js';

import {
  permitirPermissao,
} from '../middlewares/permitirPermissao.js';

export function createPaymentsRouter({
  config,
  database,
}) {
  const router = Router();

  const controller =
    createPagamentoController({
      database,
    });

  router.use(
    createArenaAdminAccess({
      config,
      database,
    })
  );

  // Prévia de recebimento automático.

  router.post(
    '/preview',
    permitirPermissao('payments.receive'),
    controller.preview
  );

  // Histórico de recebimentos

  router.get(
    '/',

    permitirPermissao('payments.read'),

    controller.list
  );

  // Consulta de recebimento.

  router.get(
    '/:id',
    permitirPermissao('payments.read'),
    controller.get
  );

  // Confirmação do recebimento.

  router.post(
    '/',
    permitirPermissao('payments.receive'),
    controller.create
  );

  router.post(
    '/:id/reversals',
    permitirPermissao('payments.reverse'),
    controller.reverse
  );

  return router;
}
