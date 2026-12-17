
import React from 'react';

import { Outlet } from 'react-router-dom';

import AcessoNegado from '../pages/AcessoNegado.jsx';

import {
  hasPermission,
} from '../utils/permissoes.js';

export default function PermissaoRoute({
  user,
  permission,
  permissions = [],
  mode = 'all',
  children,
}) {
  const requiredPermissions = [
    ...new Set([
      ...(permission ? [permission] : []),
      ...permissions,
    ]),
  ];

  if (
    !user ||
    requiredPermissions.length === 0
  ) {
    return <AcessoNegado />;
  }

  const allowed =
    mode === 'any'
      ? requiredPermissions.some(
          (item) => hasPermission(user, item)
        )
      : requiredPermissions.every(
          (item) => hasPermission(user, item)
        );

  if (!allowed) {
    return <AcessoNegado />;
  }

  return children ?? <Outlet />;
}
