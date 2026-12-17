
import {
  getArena,
  updateArena,
} from '../services/arenaService.js';

export function createArenaController({
  database,
}) {
  async function get(req, res) {
    const arena = await getArena(
      database,
      req.actor
    );

    if (!arena) {
      return res.status(404).json({
        error: 'Arena não encontrada',
      });
    }

    return res.json({ arena });
  }

  async function update(req, res) {
    const input = req.body;

    if (
      !input ||
      Object.keys(input).length !== 1 ||
      typeof input.name !== 'string' ||
      !input.name.trim() ||
      input.name.trim().length > 200
    ) {
      return res.status(400).json({
        error: 'Dados inválidos',
      });
    }

    const arena = await updateArena(
      database,
      req.actor,
      input.name
    );

    return res.json({ arena });
  }

  return {
    get,
    update,
  };
}
