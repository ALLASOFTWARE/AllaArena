import { Router } from 'express';
import { createArenaAdminAccess } from '../middlewares/arenaAdminAccess.js';
import { permitirPermissao } from '../middlewares/permitirPermissao.js';
import * as service from '../services/agendaService.js';

export function createAgendaRouter({ config, database }) {
  const router = Router();

  const manage = permitirPermissao('reservations.manage');

  function handle(action, key = null, status = 200) {
    return async (req, res) => {
      try {
        const result = await action(req);
        return res.status(status).json(key ? { [key]: result } : result);
      } catch (error) {
        if (error instanceof service.AgendaError) {
          return res.status(error.status).json({ error: error.message });
        }

        if (error.message === 'Acesso negado') {
          return res.status(403).json({ error: error.message });
        }

        if (error.message === 'Assinatura vigente necessária' ||
            error.code === 'P2002') {
          return res.status(409).json({
            error: error.code === 'P2002'
              ? 'Operação já registrada' : error.message,
          });
        }

        throw error;
      }
    };
  }

  router.use(createArenaAdminAccess({ config, database }));
  router.use(permitirPermissao('reservations.read'));

  router.get('/', handle(r =>
    service.listAgenda(database, r.actor, r.query)
  ));

  router.post('/reservations', manage, handle(r =>
    service.createReservation(database, r.actor, r.body),
    'reservations', 201
  ));

  router.post('/reservations/:id/move', manage, handle(r =>
    service.moveReservation(database, r.actor, r.params.id, r.body),
    'reservation'
  ));

  router.post('/reservations/:id/bill', manage, handle(r =>
    service.billReservation(database, r.actor, r.params.id, r.body)
  ));

  router.post('/reservations/:id/cancel', manage, handle(r =>
    service.cancelReservation(database, r.actor, r.params.id, r.body),
    'reservation'
  ));

  router.patch('/groups/:id/court', manage, handle(r =>
    service.linkGroup(database, r.actor, r.params.id, r.body),
    'group'
  ));

  router.post('/groups/:id/release', manage, handle(r =>
    service.releaseOccurrence(database, r.actor, r.params.id, r.body),
    'occurrence'
  ));

  return router;
}
