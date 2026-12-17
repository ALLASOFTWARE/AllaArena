
import React from 'react';

export default function Login({
  slug,
  setSlug,
  email,
  setEmail,
  password,
  setPassword,
  showPassword,
  setShowPassword,
  loading,
  onLogin,
  onForgot,
  onPlatformAccess,
}) {
  return (
    <>
      <div className="auth-heading">
        <span className="auth-tag">
          ACESSO OPERACIONAL
        </span>

        <h1>Bem-vindo de volta!</h1>

        <p>
          Entre na sua conta para gerenciar sua arena.
        </p>
      </div>

      <form className="auth-form" onSubmit={onLogin}>
        <label>
          Identificador da arena

          <input
            required
            maxLength="80"
            placeholder="Ex.: arena-demo"
            value={slug}
            autoCapitalize="none"
            spellCheck={false}
            onChange={(e) => setSlug(e.target.value)}
          />
        </label>

        <label>
          E-mail

          <input
            required
            type="email"
            autoComplete="username"
            placeholder="Seu e-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label>
          Senha

          <div className="password-field">
            <input
              required
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Sua senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <button
              type="button"
              className="password-toggle"
              aria-pressed={showPassword}
              onClick={() =>
                setShowPassword(!showPassword)
              }
            >
              {showPassword ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>
        </label>

        <div className="auth-options">
          <button
            type="button"
            className="auth-link"
            disabled={loading}
            onClick={onForgot}
          >
            Esqueci minha senha
          </button>
        </div>

        <button
          className="auth-submit"
          disabled={loading}
        >
          {loading
            ? 'Entrando...'
            : 'Entrar na minha arena'}
        </button>
      </form>

      <div className="auth-divider">
        <span>Outro acesso</span>
      </div>

      <button
        className="platform-access"
        onClick={onPlatformAccess}
      >
        Acesso da plataforma
      </button>
    </>
  );
}
