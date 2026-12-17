
import { Router } from 'express';

import {
  createClienteController,
} from '../controllers/clienteController.js';

import {
  createClienteAccess,
} from '../middlewares/clienteAccess.js';

export function createClientsRouter({
  config,
  database,
}) {
  const router = Router();

  const controller =
    createClienteController({
      database,
    });

  router.use(
    createClienteAccess({
      config,
      database,
    })
  );

  router.get('/', controller.list);

  router.get('/:id', controller.get);

  router.post('/', controller.create);

  router.patch('/:id', controller.update);

  return router;
}
