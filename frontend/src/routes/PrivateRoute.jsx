
import React from 'react';

import {
  Navigate,
  Outlet,
  useLocation,
} from 'react-router-dom';

import { authPaths } from './paths.js';

export default function PrivateRoute({
  user,
  initializing = false,
  children,
}) {
  const location = useLocation();

  if (initializing) {
    return (
      <p role="status">
        Verificando sessão...
      </p>
    );
  }

  if (!user?.id || !user?.arena?.id) {
    return (
      <Navigate
        to={authPaths.login}
        state={{ from: location.pathname }}
        replace
      />
    );
  }

  return children ?? <Outlet />;
}
