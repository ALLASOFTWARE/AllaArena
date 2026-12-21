import * as rules from '../services/recorrenciaDespesaService.js';
import * as occurrences from '../services/ocorrenciaDespesaService.js';
import * as validator from '../validators/recorrenciaDespesaValidator.js';

import { isValidId } from '../validators/commonValidator.js';

const statuses = new Map([
  ['Acesso negado', 403],
  ['Recorrência não encontrada', 404],
  ['Ocorrência de despesa não encontrada', 404],
  ['Categoria de despesa não encontrada', 404],
  ['Categoria de despesa inativa', 409],
  ['Assinatura vigente necessária', 409],
  ['Chave de operação já utilizada', 409],
  ['Recorrência alterada. Atualize os dados', 409],
  ['Recorrência com histórico exige nova série para alterar calendário', 409],
  ['Período de inatividade não encontrado', 409],
  ['Ocorrência não é variável', 409],
  ['Ocorrência já dispensada', 409],
  ['Ocorrência já confirmada', 409],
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

function id(req, message = 'Recorrência não encontrada') {
  if (!isValidId(req.params.id)) {
    throw new RequestError(404, message);
  }

  return req.params.id;
}

export function createRecorrenciaDespesaController({
  database,
}) {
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

  return {
    list: handle(req =>
      rules.listExpenseRules(
        database,
        req.actor,
        validate(req.query, validator.parseExpenseRuleQuery)
      )
    ),

    get: handle(req =>
      rules.getExpenseRule(
        database,
        req.actor,
        id(req)
      ),
      'rule'
    ),

    create: handle(req =>
      rules.createExpenseRule(
        database,
        req.actor,
        validate(req.body, validator.parseExpenseRuleCreate)
      ),
      'rule',
      201
    ),

    update: handle(req =>
      rules.updateExpenseRule(
        database,
        req.actor,
        id(req),
        validate(req.body, validator.parseExpenseRuleUpdate)
      ),
      'rule'
    ),

    status: handle(req =>
      rules.setExpenseRuleStatus(
        database,
        req.actor,
        id(req),
        validate(req.body, validator.parseExpenseRuleStatus)
      ),
      'rule'
    ),

    listOccurrences: handle(req =>
      occurrences.listExpenseOccurrences(
        database,
        req.actor,
        validate(
          req.query,
          validator.parseExpenseOccurrenceQuery
        )
      )
    ),

    confirmOccurrence: handle(req =>
      occurrences.confirmExpenseOccurrence(
        database,
        req.actor,
        id(req, 'Ocorrência de despesa não encontrada'),
        validate(
          req.body,
          validator.parseExpenseOccurrenceConfirm
        )
      ),
      'occurrence',
      201
    ),
  };
}