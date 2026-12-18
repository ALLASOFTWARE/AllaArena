import { Router } from 'express';

import {
  createCaixaController,
} from '../controllers/caixaController.js';

import {
  createArenaAdminAccess,
} from '../middlewares/arenaAdminAccess.js';

import {
  permitirPermissao,
} from '../middlewares/permitirPermissao.js';

export function createCashRouter({
  config,
  database,
}) {
  const router = Router();

  const controller = createCaixaController({
    database,
  });

  // Autenticação, contexto da arena,
  // proteção CSRF e controle de cache.

  router.use(
    createArenaAdminAccess({
      config,
      database,
    })
  );

  // Cadastro de caixas

  router.get(
    '/registers',
    controller.listRegisters
  );

  router.post(
    '/registers',

    permitirPermissao('cash.manage'),

    controller.createRegister
  );

  router.patch(
    '/registers/:id',

    permitirPermissao('cash.manage'),

    controller.updateRegister
  );

  // Sessões

  router.get(
    '/sessions',
    controller.listSessions
  );

  router.post(
    '/sessions',

    permitirPermissao('cash.open'),

    controller.openSession
  );

  router.get(
    '/sessions/:id',
    controller.getSession
  );

  router.get(
    '/sessions/:id/summary',
    controller.getSummary
  );

  // Movimentações

  router.get(
    '/sessions/:id/movements',
    controller.listMovements
  );

  router.post(
    '/sessions/:id/movements',
    controller.createMovement
  );

  // Fechamento

  router.post(
    '/sessions/:id/close',

    permitirPermissao('cash.close'),

    controller.closeSession
  );

  router.get(
    '/sessions/:id/closing',
    controller.getClosing
  );

  return router;
}