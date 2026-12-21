import * as v from '../validators/produtoValidator.js';
import * as service from '../services/produtoService.js';

function validate(input, parser) {
  try { parser(input); return input; }
  catch (error) { throw new service.StockError(400, error.message); }
}
function id(req) {
  try { return v.parseProductId(req.params.id); }
  catch { throw new service.StockError(404, 'Registro não encontrado'); }
}
export function createProdutoController({ database }) {
  function handle(action, key = null, status = 200) {
    return async (req, res) => {
      try {
        const result = await action(req);
        return res.status(status).json(key ? { [key]: result } : result);
      } catch (error) {
        if (error instanceof service.StockError) return res.status(error.status).json({ error: error.message });
        if (error.message === 'Acesso negado') return res.status(403).json({ error: error.message });
        if (error.message === 'Assinatura vigente necessária') return res.status(409).json({ error: error.message });
        if (error.code === 'P2002') return res.status(409).json({ error: 'Registro ou operação já existente' });
        throw error;
      }
    };
  }
  return {
    categories: handle(req => service.listCategories(database, req.actor, validate(req.query, v.parseCategoryQuery))),
    createCategory: handle(req => service.createCategory(database, req.actor, validate(req.body, v.parseCategoryCreate)), 'category', 201),
    updateCategory: handle(req => service.updateCategory(database, req.actor, id(req), validate(req.body, v.parseCategoryUpdate)), 'category'),
    list: handle(req => service.listProducts(database, req.actor, validate(req.query, v.parseProductQuery))),
    get: handle(req => service.getProduct(database, req.actor, id(req)), 'product'),
    create: handle(req => service.createProduct(database, req.actor, validate(req.body, v.parseProductCreate)), 'product', 201),
    update: handle(req => service.updateProduct(database, req.actor, id(req), validate(req.body, v.parseProductUpdate)), 'product'),
    movements: handle(req => service.listMovements(database, req.actor, validate(req.query, v.parseMovementQuery))),
    recordMovement: handle(req => service.recordMovement(database, req.actor, id(req), validate(req.body, v.parseStockMovement)), null, 201),
    policy: handle(req => service.getPolicy(database, req.actor), 'policy'),
    setPolicy: handle(req => service.setPolicy(database, req.actor, validate(req.body, v.parseStockPolicy)), 'policy'),
  };
}
