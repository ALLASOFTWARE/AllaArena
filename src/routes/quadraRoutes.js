import { Router } from 'express';

import {
  createArenaAdminAccess,
} from '../middlewares/arenaAdminAccess.js';

import {
  permitirPermissao,
} from '../middlewares/permitirPermissao.js';

import * as service from '../services/quadraService.js';

export function createCourtsRouter({ config, database }) {
  const router = Router();

  function handle(action, key = null, status = 200) {
    return async (req, res) => {
      try {
        const result = await action(req);

        return res.status(status).json(
          key ? { [key]: result } : result
        );
      } catch (error) {
        if (error instanceof service.CourtError) {
          return res.status(error.status).json({
            error: error.message,
          });
        }

        if (error.message === 'Acesso negado') {
          return res.status(403).json({
            error: error.message,
          });
        }

        if (error.message === 'Assinatura vigente necessária') {
          return res.status(409).json({
            error: error.message,
          });
        }

        if (error.code === 'P2002') {
          return res.status(409).json({
            error: 'Quadra já cadastrada',
          });
        }

        throw error;
      }
    };
  }

  router.use(createArenaAdminAccess({ config, database }));
  router.use(permitirPermissao('courts.read'));

  router.get('/', handle(req =>
    service.listCourts(database, req.actor, req.query)
  ));

  router.post(
    '/',
    permitirPermissao('courts.manage'),
    handle(req =>
      service.createCourt(database, req.actor, req.body),
      'court',
      201
    )
  );

  router.patch(
    '/:id',
    permitirPermissao('courts.manage'),
    handle(req =>
      service.updateCourt(
        database,
        req.actor,
        req.params.id,
        req.body
      ),
      'court'
    )
  );

  return router;
}
