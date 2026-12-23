import { Router } from 'express';
import { createArenaAdminAccess } from '../middlewares/arenaAdminAccess.js';
import {
  getDashboard,
  DashboardQueryError,
} from '../services/dashboardService.js';

export function createDashboardRouter({ config, database }) {
  const router = Router();

  router.use(createArenaAdminAccess({ config, database }));

  router.get('/summary', async (req, res) => {
    try {
      const dashboard = await getDashboard(
        database, req.actor, req.query
      );

      return res.json({ dashboard });

    } catch (error) {
      if (error instanceof DashboardQueryError) {
        return res.status(400).json({ error: error.message });
      }

      if (error.message === 'Acesso negado') {
        return res.status(403).json({ error: error.message });
      }

      throw error;
    }
  });

  return router;
}
