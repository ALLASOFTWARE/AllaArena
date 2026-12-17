
import { Router } from 'express';

import {
  createPlataformaAuthController,
} from '../controllers/plataformaAuthController.js';

import {
  createOriginMiddleware,
} from '../middlewares/security.js';

export function createPlatformAuthRouters({
  config,
  database,
  deliverReset,
  logger = console,
}) {
  const publicRouter = Router();
  const privateRouter = Router();

  const controller =
    createPlataformaAuthController({
      config,
      database,
      deliverReset,
      logger,
    });

  const origin = createOriginMiddleware({
    config,
  });

  publicRouter.post(
    '/auth/login',
    origin,
    controller.login
  );

  publicRouter.post(
    '/auth/password/forgot',
    origin,
    controller.forgotPassword
  );

  publicRouter.post(
    '/auth/password/reset',
    origin,
    controller.resetPassword
  );

  privateRouter.get(
    '/auth/me',
    controller.me
  );

  privateRouter.get(
    '/auth/csrf',
    origin,
    controller.csrf
  );

  privateRouter.post(
    '/auth/logout',
    controller.logout
  );

  privateRouter.post(
    '/auth/password/change',
    controller.changePassword
  );

  return {
    publicRouter,
    privateRouter,
  };
}
