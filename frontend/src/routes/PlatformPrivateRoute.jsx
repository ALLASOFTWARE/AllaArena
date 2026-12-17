
import React from 'react';

import {
  Navigate,
  Outlet,
  useLocation,
} from 'react-router-dom';

import { authPaths } from './paths.js';

export default function PlatformPrivateRoute({
  platformUser,
  initializing = false,
  children,
}) {
  const location = useLocation();

  if (initializing) {
    return (
      <p role="status">
        Verificando sessão administrativa...
      </p>
    );
  }

  if (!platformUser?.id) {
    return (
      <Navigate
        to={authPaths.platformLogin}
        state={{ from: location.pathname }}
        replace
      />
    );
  }

  return children ?? <Outlet />;
}
