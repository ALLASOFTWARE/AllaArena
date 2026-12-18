import {
  createManualCharge,
  listCharges,
  getCharge,
  cancelManualCharge,
  getChargeSummary,
} from '../services/cobrancaService.js';

import {
  parseChargeCreate,
  parseChargeCancellation,
  parseChargeQuery,
} from '../validators/cobrancaValidator.js';

import {
  isValidId,
} from '../validators/commonValidator.js';

// Erros operacionais conhecidos

const errorStatuses = new Map([
  ['Acesso negado', 403],
  ['Cliente não encontrado', 404],
  ['Cobrança não encontrada', 404],
  ['Cliente inativo', 409],
  ['Limite de fiado excedido', 409],
  ['Assinatura vigente necessária', 409],
  ['Chave de operação já utilizada', 409],
  ['Cobrança já cancelada', 409],
  ['Cobrança com recebimentos não pode ser cancelada', 409],

  [
    'O cancelamento deve ser realizado no módulo de origem',
    409,
  ],

  [
    'Núcleo de cobranças requer integração com pagamentos',
    503,
  ],
]);

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Validação de identificadores

function getId(req) {
  if (!isValidId(req.params.id)) {
    throw new RequestError(
      404,
      'Cobrança não encontrada'
    );
  }

  return req.params.id;
}

// Validação do corpo da requisição

function getBody(req, validator) {
  try {
    validator(req.body);

    return req.body;
  } catch (error) {
    throw new RequestError(
      400,
      error.message || 'Dados inválidos'
    );
  }
}

// Validação dos filtros

function getQuery(req) {
  try {
    if (
      Object.values(req.query).some(
        value => typeof value !== 'string'
      )
    ) {
      throw new Error('Consulta inválida');
    }

    parseChargeQuery(req.query);

    return req.query;
  } catch {
    throw new RequestError(
      400,
      'Consulta inválida'
    );
  }
}

// Tratamento compartilhado das requisições

function handle(
  operation,
  {
    status = 200,
    key,
  } = {}
) {
  return async function controller(req, res) {
    try {
      const result = await operation(req);

      return res.status(status).json(
        key
          ? { [key]: result }
          : result
      );
    } catch (error) {
      if (error instanceof RequestError) {
        return res.status(error.status).json({
          error: error.message,
        });
      }

      const knownStatus = errorStatuses.get(
        error.message
      );

      if (knownStatus) {
        return res.status(knownStatus).json({
          error: error.message,
        });
      }

      if (error.code === 'P2002') {
        return res.status(409).json({
          error: 'Esta operação já foi registrada',
        });
      }

      throw error;
    }
  };
}

// Controller de cobranças

export function createCobrancaController({
  database,
}) {
  return {
    // Consultar cobranças

    list: handle(req =>
      listCharges(
        database,
        req.actor,
        getQuery(req)
      )
    ),

    // Resumo financeiro

    summary: handle(
      req =>
        getChargeSummary(
          database,
          req.actor,
          getQuery(req)
        ),
      {
        key: 'summary',
      }
    ),

    // Consultar cobrança individual

    get: handle(
      req =>
        getCharge(
          database,
          req.actor,
          getId(req)
        ),
      {
        key: 'charge',
      }
    ),

    // Criar cobrança avulsa

    create: handle(
      req =>
        createManualCharge(
          database,
          req.actor,
          getBody(
            req,
            parseChargeCreate
          )
        ),
      {
        status: 201,
        key: 'charge',
      }
    ),

    // Cancelar cobrança avulsa

    cancel: handle(
      req =>
        cancelManualCharge(
          database,
          req.actor,
          getId(req),
          getBody(
            req,
            parseChargeCancellation
          )
        ),
      {
        key: 'charge',
      }
    ),
  };
}