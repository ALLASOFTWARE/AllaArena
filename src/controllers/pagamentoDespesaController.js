import {
  payExpense,
  getExpensePayment,
  listExpensePayments,
} from '../services/pagamentoDespesaService.js';

import {
  reverseExpensePayment,
} from '../services/estornoDespesaService.js';

import {
  parseExpensePaymentCreate,
  parseExpensePaymentReversal,
  parseExpensePaymentQuery,
} from '../validators/pagamentoDespesaValidator.js';

import {
  isValidId,
} from '../validators/commonValidator.js';

const statuses = new Map([
  ['Acesso negado', 403],
  ['Caixa pertence a outro operador', 403],

  ['Pagamento de despesa não encontrado', 404],
  ['Conta a pagar não encontrada', 404],

  ['Caixa aberto não encontrado', 409],
  ['Assinatura vigente necessária', 409],
  ['Chave de operação já utilizada', 409],
  ['Conta a pagar cancelada', 409],
  ['Valor excede saldo da conta a pagar', 409],

  [
    'Saldo em dinheiro insuficiente para pagar despesa',
    409,
  ],

  [
    'Valor excede saldo disponível para estorno',
    409,
  ],

  ['Conta não pertence ao pagamento', 400],

  [
    'Estorno externo não pode movimentar o caixa',
    400,
  ],
]);

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function validate(input, parser) {
  try {
    parser(input);
    return input;
  } catch (error) {
    throw new RequestError(
      400,
      error.message || 'Dados inválidos'
    );
  }
}

function getId(req) {
  if (!isValidId(req.params.id)) {
    throw new RequestError(
      404,
      'Pagamento de despesa não encontrado'
    );
  }

  return req.params.id;
}

function handle(action, key, status = 200) {
  return async (req, res) => {
    try {
      const result = await action(req);

      return res.status(status).json(
        key ? { [key]: result } : result
      );
    } catch (error) {
      const known = error instanceof RequestError
        ? error.status
        : statuses.get(error.message);

      if (known) {
        return res.status(known).json({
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

export function createPagamentoDespesaController({
  database,
}) {
  return {
    // Histórico.

    list: handle(req =>
      listExpensePayments(
        database,
        req.actor,
        validate(req.query, parseExpensePaymentQuery)
      )
    ),

    // Detalhes do pagamento.

    get: handle(
      req => getExpensePayment(
        database,
        req.actor,
        getId(req)
      ),
      'payment'
    ),

    // Registrar pagamento.

    create: handle(
      req => payExpense(
        database,
        req.actor,
        validate(req.body, parseExpensePaymentCreate)
      ),
      'payment',
      201
    ),

    // Registrar estorno.

    reverse: handle(
      req => reverseExpensePayment(
        database,
        req.actor,
        getId(req),
        validate(req.body, parseExpensePaymentReversal)
      ),
      'reversal',
      201
    ),
  };
}