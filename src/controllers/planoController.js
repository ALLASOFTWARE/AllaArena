
import {
  listPlans,
  createPlan,
  createPlanVersion,
  updatePlan,
} from '../services/planoService.js';

import {
  parsePage,
} from '../utils/pagination.js';

export function createPlanoController({
  database,
}) {
  async function list(req, res) {
    const page = parsePage(req.query.page);

    const search =
      req.query.search === undefined
        ? ''
        : req.query.search;

    if (
      page === null ||
      typeof search !== 'string' ||
      search.length > 100
    ) {
      return res.status(400).json({
        error: 'Consulta inválida',
      });
    }

    return res.json(
      await listPlans(database, {
        page,
        search,
      })
    );
  }

  async function create(req, res) {
    try {
      const result = await createPlan(
        database,
        req.platformSession.userId,
        req.body
      );

      return res.status(201).json(result);
    } catch (error) {
      if (error.message === 'Dados inválidos') {
        return res.status(400).json({
          error: 'Dados inválidos',
        });
      }

      throw error;
    }
  }

  async function createVersion(req, res) {
    try {
      const result = await createPlanVersion(
        database,
        req.platformSession.userId,
        req.params.id,
        req.body
      );

      return res.status(201).json(result);
    } catch (error) {
      if (error.message === 'Dados inválidos') {
        return res.status(400).json({
          error: 'Dados inválidos',
        });
      }

      if (error.message === 'Plano não encontrado') {
        return res.status(404).json({
          error: 'Plano não encontrado',
        });
      }

      throw error;
    }
  }

  async function update(req, res) {
    try {
      const plan = await updatePlan(
        database,
        req.platformSession.userId,
        req.params.id,
        req.body
      );

      if (!plan) {
        return res.status(404).json({
          error: 'Plano não encontrado',
        });
      }

      return res.json({ plan });
    } catch (error) {
      if (error.message === 'Dados inválidos') {
        return res.status(400).json({
          error: 'Dados inválidos',
        });
      }

      throw error;
    }
  }

  return {
    list,
    create,
    createVersion,
    update,
  };
}
