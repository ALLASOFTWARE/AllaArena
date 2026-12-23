import * as service from '../services/associacaoService.js';

export function createAssociacaoController({ database }) {
  function handle(action, key = null, status = 200) {
    return async (req, res) => {
      try {
        const result = await action(req);

        return res.status(status).json(
          key ? { [key]: result } : result
        );
      } catch (error) {
        if (error instanceof service.AssociationError) {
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
            error: 'Registro já existente',
          });
        }

        throw error;
      }
    };
  }

  return {
    plans: handle(r =>
      service.listPlans(database, r.actor, r.query)
    ),

    createPlan: handle(r =>
      service.createPlan(database, r.actor, r.body),
      'plan', 201
    ),

    updatePlan: handle(r =>
      service.updatePlan(database, r.actor, r.params.id, r.body),
      'plan'
    ),

    groups: handle(r =>
      service.listGroups(database, r.actor, r.query)
    ),

    createGroup: handle(r =>
      service.createGroup(database, r.actor, r.body),
      'group', 201
    ),

    updateGroup: handle(r =>
      service.updateGroup(database, r.actor, r.params.id, r.body),
      'group'
    ),

    members: handle(r =>
      service.listMembers(database, r.actor, r.query)
    ),

    clients: handle(r =>
      service.listClients(database, r.actor, r.query)
    ),

    updateMember: handle(r =>
      service.updateMember(database, r.actor, r.params.id, r.body),
      'member'
    ),

    endMember: handle(r =>
      service.endMember(database, r.actor, r.params.id, r.body),
      'member'
    ),

    memberCharges: handle(r =>
      service.listMemberCharges(database, r.actor, r.params.id, r.query)
    ),

    cancelMembershipCharge: handle(r =>
      service.cancelMembershipCharge(
        database, r.actor, r.params.id, r.params.chargeId, r.body
      ),
      'charge'
    ),

    createMember: handle(r =>
      service.createMember(database, r.actor, r.body),
      'member', 201
    ),
  };
}
