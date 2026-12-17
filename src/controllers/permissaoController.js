
import {
  listRoles,
  getUserPermissions,
  createStockRole,
  updateRolePermissions,
  updateUserPermissions,
} from '../services/userAccessService.js';

import {
  isValidId,
} from '../validators/commonValidator.js';

export function createPermissaoController({
  database,
}) {
  async function roles(req, res) {
    const roles = await listRoles(
      database,
      req.actor
    );

    return res.json({ roles });
  }

  async function userPermissions(req, res) {
    if (!isValidId(req.params.id)) {
      return res.status(404).json({
        error: 'Usuário não encontrado',
      });
    }

    const user = await getUserPermissions(
      database,
      req.actor,
      req.params.id
    );

    if (!user) {
      return res.status(404).json({
        error: 'Usuário não encontrado',
      });
    }

    return res.json({ user });
  }

  async function createStock(req, res) {
    try {
      const role = await createStockRole(
        database,
        req.actor
      );

      return res.status(201).json({ role });
    } catch (error) {
      if (error.message === 'Acesso negado') {
        return res.status(403).json({
          error: 'Acesso negado',
        });
      }

      if (error.code === 'P2002') {
        return res.status(409).json({
          error: 'Perfil de estoque já cadastrado',
        });
      }

      throw error;
    }
  }

  async function updateRole(req, res) {
    if (!isValidId(req.params.id)) {
      return res.status(404).json({
        error: 'Perfil não encontrado',
      });
    }

    try {
      await updateRolePermissions(
        database,
        req.actor,
        req.params.id,
        req.body?.permissions
      );

      return res.status(204).end();
    } catch (error) {
      if (
        error.message === 'Perfil não encontrado'
      ) {
        return res.status(404).json({
          error: 'Perfil não encontrado',
        });
      }

      if (error.message === 'Dados inválidos') {
        return res.status(400).json({
          error: 'Dados inválidos',
        });
      }

      if (error.message === 'Acesso negado') {
        return res.status(403).json({
          error: 'Acesso negado',
        });
      }

      throw error;
    }
  }

  async function updateUser(req, res) {
    if (!isValidId(req.params.id)) {
      return res.status(404).json({
        error: 'Usuário não encontrado',
      });
    }

    try {
      await updateUserPermissions(
        database,
        req.actor,
        req.params.id,
        req.body?.permissions
      );

      return res.status(204).end();
    } catch (error) {
      if (
        error.message === 'Usuário não encontrado'
      ) {
        return res.status(404).json({
          error: 'Usuário não encontrado',
        });
      }

      if (error.message === 'Dados inválidos') {
        return res.status(400).json({
          error: 'Dados inválidos',
        });
      }

      if (error.message === 'Acesso negado') {
        return res.status(403).json({
          error: 'Acesso negado',
        });
      }

      throw error;
    }
  }

  return {
    roles,
    userPermissions,
    createStock,
    updateRole,
    updateUser,
  };
}
