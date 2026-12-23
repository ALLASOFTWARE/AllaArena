import { reversePayment } from '../services/estornoService.js';
import { parsePaymentReversal } from '../validators/estornoValidator.js';
import {
  receivePayment,
  getPayment,
} from '../services/pagamentoService.js';

import {
  parsePaymentCreate,
  parsePaymentPreview,
  parsePaymentQuery,
} from '../validators/pagamentoValidator.js';

import {
  isValidId,
} from '../validators/commonValidator.js';

import {
  previewClientPayment,
} from '../services/recebimentoClienteService.js';

import {
  listPayments,
} from '../services/historicoRecebimentosService.js';


const statuses = new Map([
  ['Estorno de venda exige fluxo da comanda', 409],
  ['Cobrança não pertence ao pagamento', 400],
  ['Valor excede saldo disponível para estorno', 409],
  ['Saldo em dinheiro insuficiente para estorno', 409],
  ['Acesso negado', 403],

  ['Pagamento não encontrado', 404],

  ['Pagador não encontrado', 404],

  ['Cobrança não encontrada', 404],

  ['Caixa aberto não encontrado', 409],

  ['Caixa pertence a outro operador', 403],

  ['Assinatura vigente necessária', 409],

  ['Chave de operação já utilizada', 409],

  ['Cobrança cancelada', 409],

  ['Valor excede saldo da cobrança', 409],

  ['Cobrança sem cliente cadastrado', 409],

  ['Selecione cobranças do mesmo cliente', 400],

  [
    'Cliente do pagamento não corresponde às cobranças',
    400,
  ],

  ['Cliente não encontrado', 404],

  ['Valor excede saldo disponível', 409],

  [
    'Não foi possível distribuir o recebimento',
    409,
  ],
]);

export function createPagamentoController({
  database,
}) {
  async function handle(
    res,
    action,
    status = 200,
    key = 'payment'
  ) {
    try {
      return res.status(status).json({
        [key]: await action(),
      });
    } catch (error) {
      if (statuses.has(error.message)) {
        return res
          .status(statuses.get(error.message))
          .json({
            error: error.message,
          });
      }

      if (error.code === 'P2002') {
        return res.status(409).json({
          error:
            'Esta operação já foi registrada',
        });
      }

      throw error;
    }
  }

  

  return {
    async list(req, res) {
      try {
        parsePaymentQuery(req.query);
      } catch (error) {
        return res.status(400).json({
          error: error.message,
        });
      }

      try {
        const result = await listPayments(
          database,
          req.actor,
          req.query
        );

        return res.json(result);
      } catch (error) {
        if (statuses.has(error.message)) {
          return res
            .status(statuses.get(error.message))
            .json({
              error: error.message,
            });
        }

        throw error;
      }
    },
    
    async preview(req, res) {
      try {
        parsePaymentPreview(req.body);
      } catch (error) {
        return res.status(400).json({
          error: error.message,
        });
      }

      try {
        const preview =
          await previewClientPayment(
            database,
            req.actor,
            req.body
          );

        return res.json({
          preview,
        });
      } catch (error) {
        if (statuses.has(error.message)) {
          return res
            .status(statuses.get(error.message))
            .json({
              error: error.message,
            });
        }

        throw error;
      }
    },
    create(req, res) {
      try {
        parsePaymentCreate(req.body);
      } catch (error) {
        return res.status(400).json({
          error: error.message,
        });
      }

      return handle(
        res,
        () =>
          receivePayment(
            database,
            req.actor,
            req.body
          ),
        201
      );
    },

    reverse(req, res) {
      if (!isValidId(req.params.id)) {
        return res.status(404).json({ error: 'Pagamento não encontrado' });
      }
      try {
        parsePaymentReversal(req.body);
      } catch (error) {
        return res.status(400).json({ error: error.message });
      }
      return handle(res, () => reversePayment(database, req.actor, req.params.id, req.body), 201, 'reversal');
    },

    get(req, res) {
      if (!isValidId(req.params.id)) {
        return res.status(404).json({
          error: 'Pagamento não encontrado',
        });
      }

      return handle(
        res,
        () =>
          getPayment(
            database,
            req.actor,
            req.params.id
          )
      );
    },
  };
}
