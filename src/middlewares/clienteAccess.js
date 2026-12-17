import {
  sessionCookie,
} from '../utils/sessionCookie.js';

import {
  resolveUserSession,
  validCsrf,
} from '../services/sessionService.js';

import {
  hasPermission,
} from '../utils/permissions.js';

export function createClienteAccess({
  config,
  database,
}) {
  return async function clienteAccess(
    req,
    res,
    next
  ) {
    res.set('Cache-Control', 'no-store');

    const session = await resolveUserSession(
      database,
      sessionCookie(req)
    );

    if (!session) {
      return res.status(401).json({
        error: 'Autenticação necessária',
      });
    }

    const permission =
      req.method === 'GET'
        ? 'clients.read'
        : 'clients.write';

    const allowed = hasPermission(
      session.user.role.permissions.map(
        (item) => item.permission
      ),
      session.user.permissions,
      permission
    );

    if (!allowed) {
      return res.status(403).json({
        error: 'Acesso negado',
      });
    }

    if (
      req.method !== 'GET' &&
      (
        req.get('Origin') !== config.corsOrigin ||
        !validCsrf(
          session,
          req.get('X-CSRF-Token')
        )
      )
    ) {
      return res.status(403).json({
        error: 'Requisição não autorizada',
      });
    }

    req.actor = {
      arenaId: session.arenaId,
      userId: session.userId,
    };

    return next();
  };
}
