
import {
  listPlatformAuditEvents,
} from '../services/plataformaAuditoriaService.js';

import {
  parsePage,
} from '../utils/pagination.js';

export function createPlataformaAuditoriaController({
  database,
}) {
  async function list(req, res) {
    const page = parsePage(req.query.page);

    const entity =
      req.query.entity === undefined
        ? ''
        : req.query.entity;

    if (
      page === null ||
      typeof entity !== 'string' ||
      entity.length > 80
    ) {
      return res.status(400).json({
        error: 'Consulta inválida',
      });
    }

    const result =
      await listPlatformAuditEvents(
        database,
        { page, entity }
      );

    return res.json(result);
  }

  return { list };
}
