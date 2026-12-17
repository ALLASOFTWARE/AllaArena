
import {
  validCsrf,
} from '../services/sessionService.js';

const protectedMethods = [
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
];

export function createPlatformCsrfMiddleware({
  config,
}) {
  return function csrfPlataforma(
    req,
    res,
    next
  ) {
    if (!protectedMethods.includes(req.method)) {
      return next();
    }

    if (
      req.get('Origin') !== config.corsOrigin ||
      !validCsrf(
        req.platformSession,
        req.get('X-CSRF-Token')
      )
    ) {
      return res.status(403).json({
        error: 'Requisição não autorizada',
      });
    }

    return next();
  };
}
