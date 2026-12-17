
import React, { useEffect, useState } from 'react';
import {
  useLocation,
  useNavigate,
} from 'react-router-dom';

import './index.css';

import { ArenaPanel } from './ArenaPanel.jsx';
import { PlatformPanel } from './PlatformPanel.jsx';

import authService from './services/authService.js';

import AuthLayout from './layouts/AuthLayout.jsx';
import Login from './pages/Login.jsx';
import ResetarSenha from './pages/ResetarSenha.jsx';

import AppRoutes from './routes/AppRoutes.jsx';
import { arenaPaths, authPaths } from './routes/paths.js';

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [csrf, setCsrf] = useState('');

  const [slug, setSlug] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const platform = location.pathname.startsWith('/plataforma/');

  const platformReset =
    location.pathname === authPaths.platformResetPassword;

  const isResetPage =
    location.pathname === authPaths.resetPassword ||
    platformReset;

  const [resetToken, setResetToken] = useState(() =>
    isResetPage ? location.hash.slice(1) : ''
  );

  useEffect(() => {
    if (!isResetPage) {
      setResetToken('');
      return;
    }

    if (location.hash) {
      setResetToken(location.hash.slice(1));

      navigate(location.pathname, {
        replace: true,
      });
    }
  }, [
    isResetPage,
    location.hash,
    location.pathname,
    navigate,
  ]);

  useEffect(() => {
    let active = true;

    if (platform || isResetPage) {
      setUser(null);
      setCsrf('');
      setInitializing(false);

      return () => {
        active = false;
      };
    }

    setInitializing(true);

    Promise.all([
      authService.me(),
      authService.csrf(),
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
        if (active) setInitializing(false);
      });

    return () => {
      active = false;
    };
  }, [platform, isResetPage]);

  async function login(event) {
    event.preventDefault();

    if (loading) return;

    setMessage('');
    setLoading(true);

    try {
      const result = await authService.login({
        slug,
        email,
        password,
      });

      const profile = await authService.me();

      setPassword('');
      setCsrf(result.csrfToken);
      setUser(profile);

      navigate(arenaPaths.overview, {
        replace: true,
      });
    } catch (error) {
      setMessage(
        error.status === 429
          ? 'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.'
          : 'Não foi possível entrar. Confira os dados e tente novamente.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    try {
      await authService.logout(csrf);

      setUser(null);
      setCsrf('');
      setPassword('');
      setMessage('');

      navigate(authPaths.login, {
        replace: true,
      });
    } catch {
      setMessage(
        'Não foi possível sair. Tente novamente.'
      );
    }
  }

  async function forgot() {
    if (loading) return;

    if (!slug.trim() || !email.trim()) {
      setMessage(
        'Informe o identificador da arena e seu e-mail.'
      );

      return;
    }

    setMessage('');
    setLoading(true);

    try {
      await authService.forgotPassword({
        slug,
        email,
      });

      setMessage(
        'Se os dados estiverem corretos, as instruções serão enviadas.'
      );
    } catch {
      setMessage(
        'Não foi possível solicitar a recuperação. Tente novamente.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function reset(event) {
    event.preventDefault();

    if (loading) return;

    if (!resetToken) {
      setMessage(
        'Link de recuperação inválido. Solicite um novo link.'
      );

      return;
    }

    setLoading(true);
    setMessage('');

    try {
      await authService.resetPassword({
        token: resetToken,
        password,
        platform: platformReset,
      });

      setPassword('');
      setResetToken('');

      setMessage(
        'Senha redefinida. Acesse a página inicial para entrar.'
      );
    } catch {
      setMessage(
        'Não foi possível redefinir a senha. Confira o link e a nova senha.'
      );
    } finally {
      setLoading(false);
    }
  }

  function changeAccess(isPlatform) {
    setPassword('');
    setMessage('');
    setShowPassword(false);
    setInitializing(!isPlatform);

    navigate(
      isPlatform
        ? authPaths.platformLogin
        : authPaths.login
    );
  }

  function handleSessionEnded() {
    setUser(null);
    setCsrf('');
    setPassword('');

    setMessage(
      'Senha alterada. Entre novamente.'
    );

    navigate(authPaths.login, {
      replace: true,
    });
  }

  if (initializing && !platform && !isResetPage) {
    return (
      <div className="app-loading">
        <div className="loading-spinner" />

        <p>Carregando Alla Arena...</p>
      </div>
    );
  }

  const feedback = message && (
    <div className="auth-feedback" role="status">
      {message}
    </div>
  );

  const loginElement = (
    <AuthLayout>
      <Login
        slug={slug}
        setSlug={setSlug}
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        showPassword={showPassword}
        setShowPassword={setShowPassword}
        loading={loading}
        onLogin={login}
        onForgot={forgot}
        onPlatformAccess={() => changeAccess(true)}
      />

      {feedback}
    </AuthLayout>
  );

  const arenaElement = user ? (
    <div className="authenticated-app">
      <main>
        <ArenaPanel
          user={user}
          csrf={csrf}
          onLogout={logout}
          onSessionEnded={handleSessionEnded}
          onArenaUpdated={(arena) =>
            setUser((current) => ({
              ...current,
              arena,
            }))
          }
        />

        <p role="status">{message}</p>
      </main>
    </div>
  ) : null;

  const platformElement = (
    <div className="platform-app">
      <main>
        <h1>Alla Arena</h1>

        <button
          className="secondary"
          onClick={() => changeAccess(false)}
        >
          Acesso da arena
        </button>

        <PlatformPanel />
      </main>
    </div>
  );

  const resetElement = (
    <AuthLayout>
      <ResetarSenha
        password={password}
        setPassword={setPassword}
        loading={loading}
        onReset={reset}
      />

      {feedback}
    </AuthLayout>
  );

  return (
    <AppRoutes
      user={user}
      initializing={
        initializing || platform || isResetPage
      }
      loginElement={loginElement}
      arenaElement={arenaElement}
      platformElement={platformElement}
      resetElement={resetElement}
    />
  );

}
