
import {
  listUsers,
  createUser,
  updateUserProfile,
} from '../services/usuarioService.js';

import {
  updateUserAccess,
} from '../services/userAccessService.js';

import {
  parsePage,
} from '../utils/pagination.js';

import {
  isValidId,
} from '../validators/commonValidator.js';

export function createUsuarioController({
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

    const result = await listUsers(
      database,
      req.actor,
      { page, search }
    );

    return res.json(result);
  }

  async function create(req, res) {
    try {
      const user = await createUser(
        database,
        req.actor,
        req.body
      );

      return res.status(201).json({ user });
    } catch (error) {
      if (
        error.message === 'Dados inválidos' ||
        error.message.startsWith('Senha deve')
      ) {
        return res.status(400).json({
          error: 'Dados inválidos',
        });
      }

      if (error.message === 'Acesso negado') {
        return res.status(403).json({
          error: 'Acesso negado',
        });
      }

      if (
        error.message === 'Assinatura vigente necessária' ||
        error.message === 'Limite de usuários atingido' ||
        error.code === 'P2002'
      ) {
        return res.status(409).json({
          error:
            error.code === 'P2002'
              ? 'E-mail já cadastrado nesta arena'
              : error.message,
        });
      }

      throw error;
    }
  }

  async function update(req, res) {
    if (!isValidId(req.params.id)) {
      return res.status(404).json({
        error: 'Usuário não encontrado',
      });
    }

    try {
      const user = await updateUserProfile(
        database,
        req.actor,
        req.params.id,
        req.body
      );

      if (!user) {
        return res.status(404).json({
          error: 'Usuário não encontrado',
        });
      }

      return res.json({ user });
    } catch (error) {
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

      if (error.code === 'P2002') {
        return res.status(409).json({
          error: 'E-mail já cadastrado nesta arena',
        });
      }

      throw error;
    }
  }

  async function updateAccess(req, res) {
    if (!isValidId(req.params.id)) {
      return res.status(404).json({
        error: 'Usuário não encontrado',
      });
    }

    if (
      req.body?.roleId !== undefined &&
      !isValidId(req.body.roleId)
    ) {
      return res.status(400).json({
        error: 'Dados inválidos',
      });
    }

    try {
      const user = await updateUserAccess(
        database,
        req.actor,
        req.params.id,
        req.body
      );

      return res.json({ user });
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

      if (
        error.message === 'Assinatura vigente necessária' ||
        error.message === 'Limite de usuários atingido'
      ) {
        return res.status(409).json({
          error: error.message,
        });
      }

      if (
        [
          'Acesso negado',
          'Não é permitido alterar o próprio acesso',
          'Último proprietário ativo',
        ].includes(error.message)
      ) {
        return res.status(403).json({
          error: 'Acesso negado',
        });
      }

      throw error;
    }
  }

  return {
    list,
    create,
    update,
    updateAccess,
  };
}
