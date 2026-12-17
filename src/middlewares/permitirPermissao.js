
import {
  hasPermission,
} from '../utils/permissions.js';

export function permitirPermissao(permission) {
  if (
    typeof permission !== 'string' ||
    !permission.trim()
  ) {
    throw new Error('Permissão inválida');
  }

  return function checkPermission(
    req,
    res,
    next
  ) {
    const session = req.arenaSession;

    if (!session) {
      return res.status(401).json({
        error: 'Autenticação necessária',
      });
    }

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

    return next();
  };
}
