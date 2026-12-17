
import {
  validCsrf,
} from '../services/sessionService.js';

export function createCsrfMiddleware({
  config,
}) {
  return function csrf(req, res, next) {
    const validOrigin =
      req.get('Origin') === config.corsOrigin;

    const validToken = validCsrf(
      req.arenaSession,
      req.get('X-CSRF-Token')
    );

    if (!validOrigin || !validToken) {
      return res.status(403).json({
        error: 'Requisição não autorizada',
      });
    }

    return next();
  };
}
