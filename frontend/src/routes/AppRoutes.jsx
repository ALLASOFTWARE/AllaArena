
import React from 'react';

import {
  Routes,
  Route,
  Navigate,
} from 'react-router-dom';

import PrivateRoute from './PrivateRoute.jsx';

import {
  arenaPaths,
  platformPaths,
  authPaths,
} from './paths.js';

export default function AppRoutes({
  user,
  initializing,
  loginElement,
  arenaElement,
  platformElement,
  resetElement,
}) {
  return (
    <Routes>
      {/* Rota inicial */}

      <Route
        path="/"
        element={
          <Navigate
            to={authPaths.login}
            replace
          />
        }
      />

      {/* Login operacional */}

      <Route
        path={authPaths.login}
        element={
          user ? (
            <Navigate
              to={arenaPaths.overview}
              replace
            />
          ) : (
            loginElement
          )
        }
      />

      {/* Rotas operacionais protegidas */}

      <Route
        element={
          <PrivateRoute
            user={user}
            initializing={initializing}
          />
        }
      >
        {Object.values(arenaPaths).map((path) => (
          <Route
            key={path}
            path={path}
            element={arenaElement}
          />
        ))}
      </Route>

      {/* Plataforma SaaS */}

      <Route
        path={authPaths.platformLogin}
        element={platformElement}
      />

      {Object.values(platformPaths).map((path) => (
        <Route
          key={path}
          path={path}
          element={platformElement}
        />
      ))}

      {/* Recuperação de senha */}

      <Route
        path={authPaths.resetPassword}
        element={resetElement}
      />

      <Route
        path={authPaths.platformResetPassword}
        element={resetElement}
      />

      {/* Rota inexistente */}

      <Route
        path="*"
        element={
          <Navigate
            to={authPaths.login}
            replace
          />
        }
      />
    </Routes>
  );
}
