
import { Router } from 'express';

import {
  createAuthController,
} from '../controllers/authController.js';

import {
  createAuthMiddleware,
} from '../middlewares/auth.js';

import {
  createCsrfMiddleware,
} from '../middlewares/csrf.js';

import {
  noStore,
  createOriginMiddleware,
} from '../middlewares/security.js';

export function createAuthRouter({
  config,
  database,
  deliverReset,
  logger = console,
}) {
  const router = Router();

  const controller = createAuthController({
    config,
    database,
    deliverReset,
    logger,
  });

  const auth = createAuthMiddleware({
    database,
  });

  const csrf = createCsrfMiddleware({
    config,
  });

  const validateOrigin =
    createOriginMiddleware({
      config,
    });

  router.use(noStore);

  // Rotas públicas

  router.post(
    '/login',
    validateOrigin,
    controller.login
  );

  router.post(
    '/password/forgot',
    validateOrigin,
    controller.forgotPassword
  );

  router.post(
    '/password/reset',
    validateOrigin,
    controller.resetPassword
  );

  // Rotas autenticadas

  router.use(auth);

  router.get(
    '/me',
    controller.me
  );

  router.get(
    '/csrf',
    validateOrigin,
    controller.csrf
  );

  router.post(
    '/logout',
    csrf,
    controller.logout
  );

  router.post(
    '/password/change',
    csrf,
    controller.changePassword
  );

  return router;
}
