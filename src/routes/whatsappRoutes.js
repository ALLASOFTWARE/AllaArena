import { Router } from 'express';

import {
  createArenaAdminAccess,
} from '../middlewares/arenaAdminAccess.js';

import {
  WhatsAppError,
} from '../validators/whatsappValidator.js';

import {
  getWhatsAppSettings,
  saveWhatsAppSettings,
  saveWhatsAppMonthlyPolicy,
  saveWhatsAppNotificationPolicy,
  saveWhatsAppActivation,
  listWhatsAppMessages,
  retryWhatsAppMessage,

  verifyWhatsAppConnection,
  listWhatsAppTemplates,
  saveWhatsAppTemplate,
  getWhatsAppPreference,
  saveWhatsAppPreference,
} from '../services/whatsappService.js';

export function createWhatsAppRouter({ config, database }) {
  const router = Router();

  router.use(
    createArenaAdminAccess({ config, database })
  );

  const handle = fn => async (req, res) => {
    try {
      return res.json(await fn(req));

    } catch (error) {
      if (error instanceof WhatsAppError) {
        return res.status(error.status).json({
          error: error.message,
        });
      }

      if (
        error.message === 'Acesso negado' ||
        error.message === 'Assinatura vigente necessária'
      ) {
        return res.status(403).json({
          error: error.message,
        });
      }

      throw error;
    }
  };

  router.get('/settings', handle(async req => ({
    settings: await getWhatsAppSettings(
      database, req.actor
    ),
  })));

  router.patch('/settings', handle(async req => ({
    settings: await saveWhatsAppSettings(
      database, req.actor, req.body
    ),
  })));

  router.post('/settings/check', handle(async req =>
    verifyWhatsAppConnection(
      database, req.actor, req.body
    )
  ));

  router.patch('/settings/monthly-reminders', handle(async req => ({
    settings: await saveWhatsAppMonthlyPolicy(
      database, req.actor, req.body
    ),
  })));

  router.patch('/settings/notifications', handle(async req => ({
    settings: await saveWhatsAppNotificationPolicy(
      database, req.actor, req.body
    ),
  })));

  router.patch('/settings/activation', handle(async req => ({
    settings: await saveWhatsAppActivation(
      database, req.actor, req.body
    ),
  })));

  router.get('/messages', handle(async req =>
    listWhatsAppMessages(
      database, req.actor, req.query
    )
  ));

  router.post('/messages/:id/retry', handle(async req => ({
    message: await retryWhatsAppMessage(
      database,
      req.actor,
      req.params.id,
      req.body
    ),
  })));

  router.get('/templates', handle(async req => ({
    templates: await listWhatsAppTemplates(
      database, req.actor
    ),
  })));

  router.patch('/templates/:kind', handle(async req => ({
    template: await saveWhatsAppTemplate(
      database,
      req.actor,
      req.params.kind,
      req.body
    ),
  })));

  router.get('/clients/:id/preference', handle(async req => ({
    preference: await getWhatsAppPreference(
      database, req.actor, req.params.id
    ),
  })));

  router.patch('/clients/:id/preference', handle(async req => ({
    preference: await saveWhatsAppPreference(
      database, req.actor, req.params.id, req.body
    ),
  })));

  return router;
}
