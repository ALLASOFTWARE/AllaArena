
import {
  resolvePlatformSession,
} from '../services/plataformaSessionService.js';

import {
  platformCookie,
} from '../utils/plataformaCookie.js';

export function createPlatformAuthMiddleware({
  database,
}) {
  return async function authPlataforma(
    req,
    res,
    next
  ) {
    const session = await resolvePlatformSession(
      database,
      platformCookie(req)
    );

    if (!session) {
      return res.status(401).json({
        error: 'Autenticação necessária',
      });
    }

    req.platformSession = session;

    return next();
  };
}
