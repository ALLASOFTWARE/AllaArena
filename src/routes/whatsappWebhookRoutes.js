import {
  receiveWhatsAppWebhook,
  WhatsAppWebhookError,
} from '../services/whatsappReceiptService.js';

export function createWhatsAppWebhookHandler({
  database,
  logger = console,
  env = process.env,
}) {
  return async (req, res) => {
    try {
      await receiveWhatsAppWebhook(
        database,
        req.params.arenaId,
        req.get('X-Alla-Webhook-Secret'),
        req.body,
        { env }
      );

      return res.status(204).end();

    } catch (error) {
      if (error instanceof WhatsAppWebhookError) {
        return res.status(error.status).end();
      }

      // Nunca registrar payload, token ou telefone.
      logger.error('Falha no webhook WhatsApp');

      return res.status(503).end();
    }
  };
}
