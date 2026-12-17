
import {
  createAuthMiddleware,
} from './auth.js';

import {
  createCsrfMiddleware,
} from './csrf.js';

import {
  noStore,
} from './security.js';

export function createArenaAdminAccess({
  config,
  database,
}) {
  const auth = createAuthMiddleware({
    database,
  });

  const csrf = createCsrfMiddleware({
    config,
  });

  return [
    noStore,

    auth,

    (req, res, next) => {
      if (
        ['GET', 'HEAD', 'OPTIONS']
          .includes(req.method)
      ) {
        return next();
      }

      return csrf(req, res, next);
    },

    (req, res, next) => {
      req.actor = {
        arenaId: req.arenaSession.arenaId,
        userId: req.arenaSession.userId,
      };

      return next();
    },
  ];
}
