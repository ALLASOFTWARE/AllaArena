
import React, { useState } from 'react';

import CampoInput from '../components/CampoInput.jsx';

export default function PlataformaLogin({
  email,
  setEmail,
  password,
  setPassword,
  onLogin,
  onForgot,
  message,
}) {
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleLogin(event) {
    event.preventDefault();

    if (loading) return;

    setLoading(true);

    try {
      await onLogin(event);
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot() {
    if (loading) return;

    setLoading(true);

    try {
      await onForgot();
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form onSubmit={handleLogin}>
        <h2>Entrar na plataforma</h2>

        <p>Área exclusiva da administração SaaS.</p>

        <CampoInput
          label="E-mail"
          type="email"
          autoComplete="username"
          placeholder="Informe seu e-mail"
          value={email}
          required
          disabled={loading}
          onChange={(event) =>
            setEmail(event.target.value)
          }
        />

        <CampoInput
          label="Senha"
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          placeholder="Informe sua senha"
          value={password}
          required
          disabled={loading}
          onChange={(event) =>
            setPassword(event.target.value)
          }
        />

        <label>
          <input
            type="checkbox"
            checked={showPassword}
            onChange={(event) =>
              setShowPassword(event.target.checked)
            }
          />

          Mostrar senha
        </label>

        <button
          type="submit"
          disabled={loading}
        >
          {loading ? 'Aguarde...' : 'Entrar'}
        </button>

        <button
          type="button"
          className="secondary"
          disabled={loading}
          onClick={handleForgot}
        >
          Esqueci minha senha
        </button>
      </form>

      <p role="status">{message}</p>
    </>
  );
}
