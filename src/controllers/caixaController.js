import {
  createCashRegister,
  updateCashRegister,
  listCashRegisters,
  openCashSession,
  listCashSessions,
  getCashSession,
  getCashSummary,
  createCashManualMovement,
  listCashMovements,
  closeCashSession,
  getCashClosing,
} from '../services/caixaService.js';

import {
  parseCashRegisterCreate,
  parseCashRegisterUpdate,
  parseCashSessionOpen,
  parseCashManualMovement,
  parseCashSessionClose,
} from '../validators/caixaValidator.js';

import {
  isValidId,
} from '../validators/commonValidator.js';

// Erros operacionais conhecidos

const errorStatuses = new Map([
  ['Acesso negado', 403],

  ['Assinatura vigente necessária', 409],

  ['Caixa não encontrado', 404],

  ['Sessão de caixa não encontrada', 404],

  ['Nome de caixa já cadastrado', 409],

  ['Não é possível inativar um caixa aberto', 409],

  ['Caixa indisponível para abertura', 409],

  ['Este caixa já está aberto', 409],

  ['O usuário já possui um caixa aberto', 409],

  ['Este caixa já está fechado', 409],

  ['Este caixa ainda está aberto', 409],

  ['Chave de operação já utilizada', 409],

  ['Saldo em dinheiro insuficiente', 409],

  ['Consulta inválida', 400],

  ['Identificador inválido', 400],

  ['Forma de pagamento inválida', 400],

  ['Tipo de movimentação inválido', 400],

  [
    'Informe uma justificativa para a diferença de caixa',
    400,
  ],
]);

class RequestError extends Error {
  constructor(status, message) {
    super(message);

    this.status = status;
  }
}

// Validação do identificador recebido na URL

function getId(req) {
  if (!isValidId(req.params.id)) {
    throw new RequestError(
      404,
      'Registro não encontrado'
    );
  }

  return req.params.id;
}

// Validação do corpo da requisição

function getBody(req, validator) {
  try {
    validator(req.body);

    return req.body;
  } catch {
    throw new RequestError(
      400,
      'Dados inválidos'
    );
  }
}

// Validação dos parâmetros de consulta

function getQuery(req, allowedKeys) {
  const query = req.query;

  for (const key of Object.keys(query)) {
    if (
      !allowedKeys.includes(key) ||
      typeof query[key] !== 'string'
    ) {
      throw new RequestError(
        400,
        'Consulta inválida'
      );
    }
  }

  return query;
}

// Tratamento compartilhado das operações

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
          error:
            'Já existe um registro ou operação com esses dados',
        });
      }

      // Erros inesperados são tratados pelo
      // middleware central da aplicação.

      throw error;
    }
  };
}

export function createCaixaController({
  database,
}) {
  return {
    // Cadastro de caixas

    listRegisters: handle(req =>
      listCashRegisters(
        database,
        req.actor,
        getQuery(req, ['page', 'search'])
      )
    ),

    createRegister: handle(
      req =>
        createCashRegister(
          database,
          req.actor,
          getBody(
            req,
            parseCashRegisterCreate
          )
        ),
      {
        status: 201,
        key: 'register',
      }
    ),

    updateRegister: handle(
      req =>
        updateCashRegister(
          database,
          req.actor,
          getId(req),
          getBody(
            req,
            parseCashRegisterUpdate
          )
        ),
      {
        key: 'register',
      }
    ),

    // Sessões de caixa

    listSessions: handle(req =>
      listCashSessions(
        database,
        req.actor,
        getQuery(req, [
          'page',
          'status',
          'cashRegisterId',
        ])
      )
    ),

    openSession: handle(
      req =>
        openCashSession(
          database,
          req.actor,
          getBody(
            req,
            parseCashSessionOpen
          )
        ),
      {
        status: 201,
        key: 'session',
      }
    ),

    getSession: handle(
      req =>
        getCashSession(
          database,
          req.actor,
          getId(req)
        ),
      {
        key: 'session',
      }
    ),

    getSummary: handle(req =>
      getCashSummary(
        database,
        req.actor,
        getId(req)
      )
    ),

    // Movimentações

    listMovements: handle(req =>
      listCashMovements(
        database,
        req.actor,
        getId(req),
        getQuery(req, [
          'page',
          'method',
          'type',
        ])
      )
    ),

    createMovement: handle(
      req =>
        createCashManualMovement(
          database,
          req.actor,
          getId(req),
          getBody(
            req,
            parseCashManualMovement
          )
        ),
      {
        status: 201,
        key: 'movement',
      }
    ),

    // Fechamento

    closeSession: handle(req =>
      closeCashSession(
        database,
        req.actor,
        getId(req),
        getBody(
          req,
          parseCashSessionClose
        )
      )
    ),

    getClosing: handle(req =>
      getCashClosing(
        database,
        req.actor,
        getId(req)
      )
    ),
  };
}