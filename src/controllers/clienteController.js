
import {
  listClients,
  createClient,
  getClient,
  updateClient,
} from '../services/clienteService.js';

import {
  isClientId,
  parseClientQuery,
} from '../validators/clienteValidator.js';

export function createClienteController({
  database,
}) {
  async function list(req, res) {
    const query = parseClientQuery(req.query);

    if (!query) {
      return res.status(400).json({
        error: 'Consulta inválida',
      });
    }

    const result = await listClients(
      database,
      req.actor,
      query
    );

    return res.json(result);
  }

  async function get(req, res) {
    if (!isClientId(req.params.id)) {
      return res.status(404).json({
        error: 'Cliente não encontrado',
      });
    }

    const client = await getClient(
      database,
      req.actor,
      req.params.id
    );

    if (!client) {
      return res.status(404).json({
        error: 'Cliente não encontrado',
      });
    }

    return res.json({ client });
  }

  async function create(req, res) {
    try {
      const result = await createClient(
        database,
        req.actor,
        req.body
      );

      return res.status(201).json(result);
    } catch (error) {
      if (error.code === 'P2002') {
        return res.status(409).json({
          error: 'CPF já cadastrado nesta arena',
        });
      }

      if (
        /^(Nome|Observações|Data|Limite|CPF|Telefone)/i
          .test(error.message)
      ) {
        return res.status(400).json({
          error: 'Dados inválidos',
        });
      }

      throw error;
    }
  }

  async function update(req, res) {
    if (!isClientId(req.params.id)) {
      return res.status(404).json({
        error: 'Cliente não encontrado',
      });
    }

    try {
      const result = await updateClient(
        database,
        req.actor,
        req.params.id,
        req.body
      );

      if (!result) {
        return res.status(404).json({
          error: 'Cliente não encontrado',
        });
      }

      return res.json(result);
    } catch (error) {
      if (error.code === 'P2002') {
        return res.status(409).json({
          error: 'CPF já cadastrado nesta arena',
        });
      }

      if (
        /^(Dados|Nome|Observações|Data|Limite|CPF|Telefone)/i
          .test(error.message)
      ) {
        return res.status(400).json({
          error: 'Dados inválidos',
        });
      }

      throw error;
    }
  }

  return {
    list,
    get,
    create,
    update,
  };
}
