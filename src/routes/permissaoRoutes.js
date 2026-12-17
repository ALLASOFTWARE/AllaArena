
import { Router } from 'express';

import {
  createPermissaoController,
} from '../controllers/permissaoController.js';

import {
  permitirPermissao,
} from '../middlewares/permitirPermissao.js';

export function createPermissaoRouter({
  database,
}) {
  const router = Router();

  const controller =
    createPermissaoController({
      database,
    });

  router.get(
    '/roles',
    permitirPermissao('users.read'),
    controller.roles
  );

  router.get(
    '/users/:id/permissions',
    permitirPermissao('users.read'),
    controller.userPermissions
  );

  router.post(
    '/roles/stock',
    permitirPermissao('users.manage'),
    controller.createStock
  );

  router.put(
    '/roles/:id/permissions',
    permitirPermissao('users.manage'),
    controller.updateRole
  );

  router.put(
    '/users/:id/permissions',
    permitirPermissao('users.manage'),
    controller.updateUser
  );

  return router;
}
