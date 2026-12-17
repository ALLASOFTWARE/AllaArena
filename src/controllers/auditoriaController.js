
import {
  listAuditEvents,
} from '../services/auditoriaService.js';

import {
  parsePage,
} from '../utils/pagination.js';

export function createAuditoriaController({
  database,
}) {
  async function list(req, res) {
    const page = parsePage(req.query.page);

    const action =
      req.query.action === undefined
        ? ''
        : req.query.action;

    const entity =
      req.query.entity === undefined
        ? ''
        : req.query.entity;

    if (
      page === null ||
      typeof action !== 'string' ||
      action.length > 80 ||
      typeof entity !== 'string' ||
      entity.length > 80
    ) {
      return res.status(400).json({
        error: 'Consulta inválida',
      });
    }

    const result = await listAuditEvents(
      database,
      req.actor,
      {
        page,
        action,
        entity,
      }
    );

    return res.json(result);
  }

  return { list };
}
