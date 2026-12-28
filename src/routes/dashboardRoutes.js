import {
  exportReport,
  ReportExportError,
} from '../services/exportacaoRelatoriosService.js';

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

  router.get('/reports/:kind/export', async (req, res) => {
    const handlers = {
      financial: getFinancialReport,
      sales: getSalesReport,
      courts: getCourtReport,
      people: getPeopleReport,
    };

    const kind = req.params.kind;

    if (!Object.hasOwn(handlers, kind)) {
      return res.status(404).json({
        error: 'Relatório não encontrado',
      });
    }

    try {
      const result = await exportReport(
        database,
        req.actor,
        handlers[kind],
        req.query
      );

      const filename = [
        'alla-arena',
        kind,
        result.section,
        result.period.from,
        result.period.to,
      ].join('-') + '.csv';

      res.setHeader(
        'Content-Disposition',
        'attachment; filename="' + filename + '"'
      );

      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');

      return res.send(result.content);

    } catch (error) {
      if (error instanceof ReportExportError) {
        return res.status(error.status).json({
          error: error.message,
        });
      }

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
