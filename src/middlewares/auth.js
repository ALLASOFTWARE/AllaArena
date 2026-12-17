
import {
  resolveUserSession,
} from '../services/sessionService.js';

import {
  sessionCookie,
} from '../utils/sessionCookie.js';

export function createAuthMiddleware({
  database,
}) {
  return async function auth(req, res, next) {
    const session = await resolveUserSession(
      database,
      sessionCookie(req)
    );

    if (!session) {
      return res.status(401).json({
        error: 'Autenticação necessária',
      });
    }

    req.arenaSession = session;

    return next();
  };
}
