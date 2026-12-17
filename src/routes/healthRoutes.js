
import { Router } from 'express';

import {
  health,
  createDatabaseHealth,
} from '../controllers/healthController.js';

export function createHealthRouter({
  database,
  logger = console,
}) {
  const router = Router();

  router.get('/', health);

  router.get(
    '/database',
    createDatabaseHealth(database, logger)
  );

  return router;
}
