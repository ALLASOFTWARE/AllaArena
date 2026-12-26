import { Router } from 'express';
import { createArenaAdminAccess } from '../middlewares/arenaAdminAccess.js';
import { permitirPermissao } from '../middlewares/permitirPermissao.js';
import { createComandaController } from '../controllers/comandaController.js';
export function createSalesRouter({config,database}) {
  const router=Router();
  const c=createComandaController({database});
  router.use(createArenaAdminAccess({config,database}));
  router.use(permitirPermissao('sales.read'));
  router.get('/tables',c.tables);
  router.post('/tables',permitirPermissao('tables.manage'),c.createTable);
  router.patch('/tables/:id',permitirPermissao('tables.manage'),c.updateTable);
  router.get('/day-use/settings',c.dayUseSettings);

  router.patch(
    '/day-use/settings',
    permitirPermissao('arena.edit'),
    c.updateDayUseSettings
  );

  router.post(
    '/:id/day-use',
    permitirPermissao('sales.edit'),
    c.addDayUse
  );

  router.get('/products',permitirPermissao('products.read'),c.products);
  router.get('/clients',c.clients); // O serviço exige sales.read e sales.open ou sales.close.
  router.get('/cash',permitirPermissao('sales.close'),c.cash);
  router.get('/',c.list);
  router.post('/',permitirPermissao('sales.open'),c.open);
  router.get('/:id',c.get);
  router.post('/:id/items',permitirPermissao('sales.edit'),c.addItem);
  router.patch('/:id/items/:itemId',permitirPermissao('sales.edit'),c.updateItem);
  router.post('/:id/transfer',permitirPermissao('sales.transfer'),c.transfer);
  router.post('/:id/close',permitirPermissao('sales.close'),c.close);
  router.get('/:id/correction',permitirPermissao('sales.reverse'),c.correctionPreview);
  router.post('/:id/correction',permitirPermissao('sales.reverse'),c.correct);
  router.post('/:id/cancel',permitirPermissao('sales.cancel'),c.cancel);
  return router;
}
