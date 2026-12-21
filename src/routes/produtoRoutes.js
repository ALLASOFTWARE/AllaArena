import { Router } from 'express';
import { createArenaAdminAccess } from '../middlewares/arenaAdminAccess.js';
import { permitirPermissao } from '../middlewares/permitirPermissao.js';
import { createProdutoController } from '../controllers/produtoController.js';

export function createProductsRouter({ config, database }) {
  const router = Router();
  const controller = createProdutoController({ database });
  router.use(createArenaAdminAccess({ config, database }));
  router.get('/categories', permitirPermissao('products.read'), controller.categories);
  router.post('/categories', permitirPermissao('products.categories.manage'), controller.createCategory);
  router.patch('/categories/:id', permitirPermissao('products.categories.manage'), controller.updateCategory);
  router.get('/movements', permitirPermissao('stock.read'), controller.movements);
  router.get('/policy', permitirPermissao('products.read'), controller.policy);
  router.patch('/policy', permitirPermissao('stock.policy.manage'), controller.setPolicy);
  router.get('/', permitirPermissao('products.read'), controller.list);
  router.post('/', permitirPermissao('products.create'), controller.create);
  router.post('/:id/movements', permitirPermissao('stock.adjust'), controller.recordMovement);
  router.get('/:id', permitirPermissao('products.read'), controller.get);
  router.patch('/:id', permitirPermissao('products.update'), controller.update);
  return router;
}
