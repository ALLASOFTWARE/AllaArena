
import React, { useEffect, useState } from 'react';

import {
  useLocation,
  useNavigate,
} from 'react-router-dom';

// Layout

import DashboardLayout from './layouts/DashboardLayout.jsx';

// Páginas

import PlataformaLogin from './pages/PlataformaLogin.jsx';
import PlataformaDashboard from './pages/PlataformaDashboard.jsx';
import PlataformaArenas from './pages/PlataformaArenas.jsx';
import PlataformaPlanos from './pages/PlataformaPlanos.jsx';
import PlataformaAssinaturas from './pages/PlataformaAssinaturas.jsx';
import PlataformaAuditoria from './pages/PlataformaAuditoria.jsx';
import PlataformaConfiguracoes from './pages/PlataformaConfiguracoes.jsx';

// Serviços e rotas

import plataformaService from './services/plataformaService.js';

import {
  platformPaths,
  authPaths,
} from './routes/paths.js';
import PlatformPrivateRoute from './routes/PlatformPrivateRoute.jsx';

// Menu da plataforma

const menuItems = [
  {
    id: 'overview',
    label: 'Visão geral',
    description: 'Gerencie a plataforma Alla Arena.',
  },
  {
    id: 'arenas',
    label: 'Arenas',
    description: 'Cadastre e consulte as arenas.',
  },
  {
    id: 'plans',
    label: 'Planos',
    description: 'Gerencie os planos comerciais.',
  },
  {
    id: 'subscriptions',
    label: 'Assinaturas',
    description: 'Gerencie as assinaturas das arenas.',
  },
  {
    id: 'audit',
    label: 'Auditoria',
    description: 'Consulte o histórico de operações.',
  },
  {
    id: 'settings',
    label: 'Configurações',
    description: 'Gerencie sua conta.',
  },
];

export function PlatformPanel() {
  const location = useLocation();
  const navigate = useNavigate();

  // Sessão

  const [initializing, setInitializing] =
    useState(true);

  const [user, setUser] = useState(null);
  const [csrf, setCsrf] = useState('');

  // Autenticação

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');

  // Página atual

  const page =
    Object.keys(platformPaths).find(
      (key) =>
        platformPaths[key] === location.pathname
    ) || 'overview';

  // Verificar sessão existente

  useEffect(() => {
    let active = true;

    Promise.all([
      plataformaService.me(),
      plataformaService.csrf(),
    ])
      .then(([profile, token]) => {
        if (!active) return;

        setUser(profile);
        setCsrf(token.csrfToken);
      })
      .catch(() => {
        if (!active) return;

        setUser(null);
        setCsrf('');
      })
      .finally(() => {
        if (active) {
          setInitializing(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  // Sincronizar navegação

  useEffect(() => {
    if (initializing) return;

    const expectedPath = user
      ? platformPaths[page]
      : authPaths.platformLogin;

    if (location.pathname !== expectedPath) {
      navigate(expectedPath, {
        replace: true,
      });
    }
  }, [
    initializing,
    user,
    page,
    location.pathname,
    navigate,
  ]);

  // Navegação

  function handleNavigation(nextPage) {
    setMessage('');

    navigate(
      platformPaths[nextPage] ||
        platformPaths.overview
    );
  }

  // Encerrar sessão local

  function handleSessionEnded(
    feedback = ''
  ) {
    setUser(null);
    setCsrf('');
    setPassword('');
    setMessage(feedback);

    navigate(authPaths.platformLogin, {
      replace: true,
    });
  }

  // Login

  async function login(event) {
    event.preventDefault();

    setMessage('');

    try {
      const token =
        await plataformaService.login({
          email: email.trim(),
          password,
        });

      const profile =
        await plataformaService.me();

      setPassword('');
      setCsrf(token.csrfToken);
      setUser(profile);
      setMessage('');

      navigate(platformPaths.overview, {
        replace: true,
      });
    } catch {
      setMessage(
        'Não foi possível entrar.'
      );
    }
  }

  // Recuperação de senha

  async function forgot() {
    setMessage('');

    if (!email.trim()) {
      setMessage('Informe seu e-mail.');
      return;
    }

    try {
      await plataformaService.forgotPassword({
        email: email.trim(),
      });

      setMessage(
        'Se os dados estiverem corretos, as instruções serão enviadas.'
      );
    } catch {
      setMessage(
        'Não foi possível solicitar a recuperação.'
      );
    }
  }

  // Logout

  async function logout() {
    try {
      await plataformaService.logout(csrf);

      handleSessionEnded();
    } catch {
      setMessage(
        'Não foi possível sair.'
      );
    }
  }

  // Carregamento inicial

  if (initializing) {
    return <p>Carregando plataforma...</p>;
  }

  // Login da plataforma

  if (
    !user &&
    location.pathname === authPaths.platformLogin
  ) {
      return (
      <PlataformaLogin
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        onLogin={login}
        onForgot={forgot}
        message={message}
      />
    );
  }

  if (!user) {
    return (
      <PlatformPrivateRoute
        platformUser={user}
        initializing={initializing}
      />
    );
  }

  // Painel administrativo

  return (
    <PlatformPrivateRoute
      platformUser={user}
      initializing={initializing}
    >
      <DashboardLayout
        title="Plataforma"
        subtitle="Administração SaaS"
        userName={user.name}
        menuItems={menuItems}
        activePage={page}
        onNavigate={handleNavigation}
        onLogout={logout}
      >
        <p role="status">{message}</p>

        {/* Dashboard */}

        {page === 'overview' && (
          <PlataformaDashboard
            user={user}
            menuItems={menuItems}
            onNavigate={handleNavigation}
          />
        )}

        {/* Arenas */}

        {page === 'arenas' && (
          <PlataformaArenas
            key={user.id}
            csrf={csrf}
          />
        )}

        {/* Planos */}

        {page === 'plans' && (
          <PlataformaPlanos
            key={user.id}
            csrf={csrf}
          />
        )}

        {/* Assinaturas */}

        {page === 'subscriptions' && (
          <PlataformaAssinaturas
            key={user.id}
            csrf={csrf}
          />
        )}

        {/* Auditoria */}

        {page === 'audit' && (
          <PlataformaAuditoria
            key={user.id}
          />
        )}

        {/* Configurações */}

        {page === 'settings' && (
          <PlataformaConfiguracoes
            key={user.id}
            user={user}
            csrf={csrf}
            onSessionEnded={handleSessionEnded}
          />
        )}
      </DashboardLayout>
      </PlatformPrivateRoute>
    );
  }
