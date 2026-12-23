import { Router } from 'express';
import { createArenaAdminAccess } from '../middlewares/arenaAdminAccess.js';
import { permitirPermissao } from '../middlewares/permitirPermissao.js';
import { createAssociacaoController } from '../controllers/associacaoController.js';

export function createAssociationsRouter({ config, database }) {
  const router = Router();

  const c = createAssociacaoController({ database });

  const manage = permitirPermissao('associations.manage');

  router.use(createArenaAdminAccess({ config, database }));
  router.use(permitirPermissao('associations.read'));

  router.get('/plans', c.plans);
  router.post('/plans', manage, c.createPlan);
  router.patch('/plans/:id', manage, c.updatePlan);

  router.get('/groups', c.groups);
  router.post('/groups', manage, c.createGroup);
  router.patch('/groups/:id', manage, c.updateGroup);

  router.get('/members', c.members);
  router.post('/members', manage, c.createMember);
  router.patch('/members/:id', manage, c.updateMember);
  router.post('/members/:id/end', manage, c.endMember);

  router.get(
    '/members/:id/charges',
    permitirPermissao('charges.read'),
    c.memberCharges
  );

  router.post(
    '/members/:id/charges/:chargeId/cancel',
    manage,
    permitirPermissao('charges.cancel'),
    c.cancelMembershipCharge
  );

  router.get('/clients', manage, c.clients);

  return router;
}
