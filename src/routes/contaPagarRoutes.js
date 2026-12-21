import { Router } from 'express';
import { createContaPagarController } from '../controllers/contaPagarController.js';
import { createArenaAdminAccess } from '../middlewares/arenaAdminAccess.js';
import { permitirPermissao } from '../middlewares/permitirPermissao.js';
import {
  createPagamentoDespesaController,
} from '../controllers/pagamentoDespesaController.js';
import {
  createRecorrenciaDespesaController,
} from '../controllers/recorrenciaDespesaController.js';

export function createPayablesRouter({ config, database }) {
  const router = Router();
  const controller = createContaPagarController({ database });
  const paymentController =
    createPagamentoDespesaController({
      database,
    });
  const recurrenceController =
    createRecorrenciaDespesaController({
      database,
    });

  router.use(createArenaAdminAccess({ config, database }));

  // Despesas recorrentes.

  router.get(
    '/recurring',
    permitirPermissao('payables.read'),
    recurrenceController.list
  );

  router.get(
    '/recurring/:id',
    permitirPermissao('payables.read'),
    recurrenceController.get
  );

  router.post(
    '/recurring',
    permitirPermissao('expenses.recurring.manage'),
    recurrenceController.create
  );

  router.patch(
    '/recurring/:id',
    permitirPermissao('expenses.recurring.manage'),
    recurrenceController.update
  );

  router.patch(
    '/recurring/:id/status',
    permitirPermissao('expenses.recurring.manage'),
    recurrenceController.status
  );

  // Ocorrências e lembretes.

  router.get(
    '/occurrences',
    permitirPermissao('payables.read'),
    recurrenceController.listOccurrences
  );

  router.post(
    '/occurrences/:id/confirm',
    permitirPermissao('expenses.recurring.manage'),
    recurrenceController.confirmOccurrence
  );

  // Histórico de pagamentos.

  router.get(
    '/payments',
    permitirPermissao('payables.read'),
    paymentController.list
  );

  // Detalhes do pagamento.

  router.get(
    '/payments/:id',
    permitirPermissao('payables.read'),
    paymentController.get
  );

  // Registrar pagamento.

  router.post(
    '/payments',
    permitirPermissao('payables.pay'),
    paymentController.create
  );

  // Estornar pagamento.

  router.post(
    '/payments/:id/reverse',
    permitirPermissao('payables.reverse'),
    paymentController.reverse
  );

  router.get('/categories', permitirPermissao('payables.read'), controller.listCategories);
  router.post('/categories', permitirPermissao('expenses.categories.manage'), controller.createCategory);
  router.patch('/categories/:id', permitirPermissao('expenses.categories.manage'), controller.updateCategory);
  router.get('/summary', permitirPermissao('payables.read'), controller.summary);
  router.get('/', permitirPermissao('payables.read'), controller.list);
  router.get('/:id', permitirPermissao('payables.read'), controller.get);
  router.post('/', permitirPermissao('payables.create'), controller.create);
  router.patch('/:id', permitirPermissao('payables.update'), controller.update);
  router.post('/:id/cancel', permitirPermissao('payables.cancel'), controller.cancel);
  return router;
}
