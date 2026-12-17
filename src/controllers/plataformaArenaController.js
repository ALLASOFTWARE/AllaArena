
import {
  listArenas,
  createArena,
  updateArena,
} from '../services/plataformaArenaService.js';

import {
  parsePage,
} from '../utils/pagination.js';

export function createPlataformaArenaController({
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
      await listArenas(database, {
        page,
        search,
      })
    );
  }

  async function create(req, res) {
    try {
      const result = await createArena(
        database,
        req.platformSession.userId,
        req.body
      );

      return res.status(201).json(result);
    } catch (error) {
      if (
        error.message === 'Dados inválidos' ||
        error.message.startsWith('Senha deve')
      ) {
        return res.status(400).json({
          error: 'Dados inválidos',
        });
      }

      if (error.code === 'P2002') {
        return res.status(409).json({
          error: 'Identificador já utilizado',
        });
      }

      throw error;
    }
  }

  async function update(req, res) {
    try {
      const arena = await updateArena(
        database,
        req.platformSession.userId,
        req.params.id,
        req.body
      );

      if (!arena) {
        return res.status(404).json({
          error: 'Arena não encontrada',
        });
      }

      return res.json({ arena });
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
    update,
  };
}
