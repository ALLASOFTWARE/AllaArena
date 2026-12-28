import { getPeopleReport } from '../services/relatorioPessoasService.js';
import { Router } from 'express';
import { createArenaAdminAccess } from '../middlewares/arenaAdminAccess.js';
import {
  getDashboard,
  DashboardQueryError,
} from '../services/dashboardService.js';

import { getFinancialReport } from '../services/relatorioFinanceiroService.js';

import { getSalesReport } from '../services/relatorioVendasService.js';

import { getCourtReport } from '../services/relatorioQuadrasService.js';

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

  router.get('/reports/financial', async (req, res) => {
    try {
      const report = await getFinancialReport(
        database,
        req.actor,
        req.query
      );

      return res.json({ report });

    } catch (error) {
      if (error instanceof DashboardQueryError) {
        return res.status(400).json({
          error: error.message,
        });
      }

      if (error.message === 'Acesso negado') {
        return res.status(403).json({
          error: error.message,
        });
      }

      throw error;
    }
  });

  router.get('/reports/sales', async (req, res) => {
    try {
      const report = await getSalesReport(
        database,
        req.actor,
        req.query
      );

      return res.json({ report });

    } catch (error) {
      if (error instanceof DashboardQueryError) {
        return res.status(400).json({
          error: error.message,
        });
      }

      if (error.message === 'Acesso negado') {
        return res.status(403).json({
          error: error.message,
        });
      }

      throw error;
    }
  });

  router.get('/reports/courts', async (req, res) => {
    try {
      const report = await getCourtReport(
        database,
        req.actor,
        req.query
      );

      return res.json({ report });

    } catch (error) {
      if (error instanceof DashboardQueryError) {
        return res.status(400).json({
          error: error.message,
        });
      }

      if (error.message === 'Acesso negado') {
        return res.status(403).json({
          error: error.message,
        });
      }

      throw error;
    }
  });

  router.get('/reports/people', async (req, res) => {
    try {
      const report = await getPeopleReport(
        database, req.actor, req.query
      );

      return res.json({ report });
    } catch (error) {
      if (error instanceof DashboardQueryError) {
        return res.status(400).json({
          error: error.message,
        });
      }

      if (error.message === 'Acesso negado') {
        return res.status(403).json({
          error: error.message,
        });
      }

      throw error;
    }
  });

  return router;
}
