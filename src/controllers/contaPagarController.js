import * as service from '../services/contaPagarService.js';
import * as validator from '../validators/contaPagarValidator.js';
import { isValidId } from '../validators/commonValidator.js';

const statuses = new Map([
  ['Acesso negado', 403],
  ['Categoria de despesa não encontrada', 404],
  ['Conta a pagar não encontrada', 404],
  ['Categoria de despesa inativa', 409],
  ['Categoria de despesa já cadastrada', 409],
  ['Assinatura vigente necessária', 409],
  ['Chave de operação já utilizada', 409],
  ['Conta a pagar já cancelada', 409],
  ['Conta a pagar com histórico de pagamentos', 409],
  ['Conta alterada. Atualize os dados', 409],
  ['Conta recorrente deve ser ajustada no módulo de origem', 409],
]);

class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function validate(input, parser) {
  try { parser(input); return input; }
  catch (error) { throw new RequestError(400, error.message || 'Dados inválidos'); }
}

function id(req, message = 'Conta a pagar não encontrada') {
  if (!isValidId(req.params.id)) throw new RequestError(404, message);
  return req.params.id;
}

export function createContaPagarController({ database }) {
  function handle(action, key, status = 200) {
    return async (req, res) => {
      try {
        const result = await action(req);
        return res.status(status).json(key ? { [key]: result } : result);
      } catch (error) {
        const known = error instanceof RequestError ? error.status : statuses.get(error.message);
        if (known) return res.status(known).json({ error: error.message });
        if (error.code === 'P2002') return res.status(409).json({ error: 'Esta operação já foi registrada' });
        throw error;
      }
    };
  }

  return {
    listCategories: handle(req => service.listExpenseCategories(database, req.actor, validate(req.query, validator.parseExpenseCategoryQuery))),
    createCategory: handle(req => service.createExpenseCategory(database, req.actor, validate(req.body, validator.parseExpenseCategoryCreate)), 'category', 201),
    updateCategory: handle(req => service.updateExpenseCategory(database, req.actor, id(req, 'Categoria de despesa não encontrada'), validate(req.body, validator.parseExpenseCategoryUpdate)), 'category'),
    list: handle(req => service.listPayables(database, req.actor, validate(req.query, validator.parsePayableQuery))),
    summary: handle(req => service.getPayableSummary(database, req.actor, validate(req.query, validator.parsePayableQuery)), 'summary'),
    get: handle(req => service.getPayable(database, req.actor, id(req)), 'payable'),
    create: handle(req => service.createPayable(database, req.actor, validate(req.body, validator.parsePayableCreate)), 'payable', 201),
    update: handle(req => service.updatePayable(database, req.actor, id(req), validate(req.body, validator.parsePayableUpdate)), 'payable'),
    cancel: handle(req => service.cancelPayable(database, req.actor, id(req), validate(req.body, validator.parsePayableCancel)), 'payable'),
  };
}
