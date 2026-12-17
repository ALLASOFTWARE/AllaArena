
import {
  listSubscriptions,
  assignSubscription,
  changeSubscriptionStatus,
  replaceSubscription,
} from '../services/assinaturaService.js';

import {
  isValidId,
} from '../validators/commonValidator.js';

export function createAssinaturaController({
  database,
}) {
  async function list(req, res) {
    const { arenaId } = req.params;

    if (!isValidId(arenaId)) {
      return res.status(404).json({
        error: 'Arena não encontrada',
      });
    }

    const subscriptions =
      await listSubscriptions(
        database,
        arenaId
      );

    return res.json({ subscriptions });
  }

  async function create(req, res) {
    try {
      const result = await assignSubscription(
        database,
        req.platformSession.userId,
        req.params.arenaId,
        req.body
      );

      return res.status(201).json(result);
    } catch (error) {
      if (error.message === 'Dados inválidos') {
        return res.status(400).json({
          error: 'Dados inválidos',
        });
      }

      if (
        error.message === 'Assinatura vigente já existe' ||
        error.code === 'P2002'
      ) {
        return res.status(409).json({
          error: 'Assinatura vigente já existe',
        });
      }

      throw error;
    }
  }

  async function updateStatus(req, res) {
    try {
      const subscription =
        await changeSubscriptionStatus(
          database,
          req.platformSession.userId,
          req.params.arenaId,
          req.params.id,
          req.body?.status
        );

      if (!subscription) {
        return res.status(404).json({
          error: 'Assinatura não encontrada',
        });
      }

      return res.json(subscription);
    } catch (error) {
      if (error.message === 'Dados inválidos') {
        return res.status(400).json({
          error: 'Dados inválidos',
        });
      }

      throw error;
    }
  }

  async function replace(req, res) {
    try {
      const subscription =
        await replaceSubscription(
          database,
          req.platformSession.userId,
          req.params.arenaId,
          req.params.id,
          req.body
        );

      if (!subscription) {
        return res.status(404).json({
          error: 'Assinatura não encontrada',
        });
      }

      return res.status(201).json(subscription);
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
    updateStatus,
    replace,
  };
}
