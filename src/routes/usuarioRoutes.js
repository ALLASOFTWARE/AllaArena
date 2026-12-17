
import { Router } from 'express';

import {
  createUsuarioController,
} from '../controllers/usuarioController.js';

import {
  permitirPermissao,
} from '../middlewares/permitirPermissao.js';

export function createUsuarioRouter({
  database,
}) {
  const router = Router();

  const controller = createUsuarioController({
    database,
  });

  router.get(
    '/users',
    permitirPermissao('users.read'),
    controller.list
  );

  router.post(
    '/users',
    permitirPermissao('users.manage'),
    controller.create
  );

  router.patch(
    '/users/:id',
    permitirPermissao('users.manage'),
    controller.update
  );

  router.patch(
    '/users/:id/access',
    permitirPermissao('users.manage'),
    controller.updateAccess
  );

  return router;
}
