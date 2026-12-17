
import React, { useEffect } from 'react';

import {
  useLocation,
  useNavigate,
} from 'react-router-dom';

// Layout

import DashboardLayout from './layouts/DashboardLayout.jsx';

// Componentes

import PermissaoRoute from './components/PermissaoRoute.jsx';

// Páginas

import Dashboard from './pages/Dashboard.jsx';
import Clientes from './pages/Clientes.jsx';
import Usuarios from './pages/Usuarios.jsx';
import Permissoes from './pages/Permissoes.jsx';
import Auditoria from './pages/Auditoria.jsx';
import Arena from './pages/Arena.jsx';

// Rotas e utilitários

import { arenaPaths } from './routes/paths.js';
import { hasPermission } from './utils/permissoes.js';

export function ArenaPanel({
  user,
  csrf,
  onLogout,
  onSessionEnded,
  onArenaUpdated,
}) {
  const location = useLocation();
  const navigate = useNavigate();

  // Permissões

  const canRead = hasPermission(
    user,
    'clients.read'
  );

  const canWrite = hasPermission(
    user,
    'clients.write'
  );

  const canAudit = hasPermission(
    user,
    'audit.read'
  );

  const canReadUsers = hasPermission(
    user,
    'users.read'
  );

  const canManageUsers = hasPermission(
    user,
    'users.manage'
  );

  // Menu de navegação

  const menuItems = [
    {
      id: 'overview',
      label: 'Visão geral',
      description: 'Acompanhe e organize sua arena.',
    },

    ...(canRead || canWrite
      ? [
          {
            id: 'clients',
            label: 'Clientes',
          },
        ]
      : []),

    ...(canReadUsers
      ? [
          {
            id: 'users',
            label: 'Usuários',
          },
        ]
      : []),

    ...(canReadUsers && canManageUsers
      ? [
          {
            id: 'permissions',
            label: 'Perfis e permissões',
          },
        ]
      : []),

    ...(canAudit
      ? [
          {
            id: 'audit',
            label: 'Auditoria',
          },
        ]
      : []),

    {
      id: 'settings',
      label: 'Configurações',
    },
  ];

  // Identificação da página atual

  const currentPage =
    Object.keys(arenaPaths).find(
      (key) =>
        arenaPaths[key] === location.pathname
    ) || 'overview';

  // Navegação pelo menu

  function handleNavigation(page) {
    const allowed = menuItems.some(
      (item) => item.id === page
    );

    navigate(
      allowed
        ? arenaPaths[page]
        : arenaPaths.overview
    );
  }

  // Normalizar rotas desconhecidas

  useEffect(() => {
    const knownPath = Object.values(
      arenaPaths
    ).includes(location.pathname);

    if (!knownPath) {
      navigate(arenaPaths.overview, {
        replace: true,
      });
    }
  }, [
    location.pathname,
    navigate,
  ]);

  // Identificação do contexto da sessão

  const sessionKey =
    `${user.arena.id}:${user.id}`;

  return (
    <DashboardLayout
      title={user.arena.name}
      subtitle="Painel operacional"
      userName={user.name}
      menuItems={menuItems}
      activePage={currentPage}
      onNavigate={handleNavigation}
      onLogout={onLogout}
    >
      {/* Dashboard */}

      {currentPage === 'overview' && (
        <Dashboard
          user={user}
          menuItems={menuItems}
          onNavigate={handleNavigation}
        />
      )}

      {/* Clientes */}

      {currentPage === 'clients' && (
        <PermissaoRoute
          user={user}
          permissions={[
            'clients.read',
            'clients.write',
          ]}
          mode="any"
        >
          <Clientes
            key={sessionKey}
            user={user}
            csrf={csrf}
          />
        </PermissaoRoute>
      )}

      {/* Usuários */}

      {currentPage === 'users' && (
        <PermissaoRoute
          user={user}
          permission="users.read"
        >
          <Usuarios
            key={sessionKey}
            user={user}
            csrf={csrf}
          />
        </PermissaoRoute>
      )}

      {/* Perfis e permissões */}

      {currentPage === 'permissions' && (
        <PermissaoRoute
          user={user}
          permissions={[
            'users.read',
            'users.manage',
          ]}
          mode="all"
        >
          <Permissoes
            key={sessionKey}
            user={user}
            csrf={csrf}
          />
        </PermissaoRoute>
      )}

      {/* Auditoria */}

      {currentPage === 'audit' && (
        <PermissaoRoute
          user={user}
          permission="audit.read"
        >
          <Auditoria
            key={sessionKey}
            user={user}
          />
        </PermissaoRoute>
      )}

      {/* Configurações */}

      {currentPage === 'settings' && (
        <Arena
          key={sessionKey}
          user={user}
          csrf={csrf}
          onArenaUpdated={onArenaUpdated}
          onSessionEnded={onSessionEnded}
        />
      )}
    </DashboardLayout>
  );
}
