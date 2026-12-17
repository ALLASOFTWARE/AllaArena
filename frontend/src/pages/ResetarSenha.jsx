
import React from 'react';

export default function ResetarSenha({
  password,
  setPassword,
  loading,
  onReset,
}) {
  return (
    <>
      <div className="auth-heading">
        <h1>Redefinir senha</h1>

        <p>
          Crie uma nova senha para sua conta.
        </p>
      </div>

      <form
        className="auth-form"
        onSubmit={onReset}
      >
        <label>
          Nova senha

          <input
            type="password"
            minLength="12"
            maxLength="1024"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        <button
          className="auth-submit"
          disabled={loading}
        >
          {loading
            ? 'Redefinindo...'
            : 'Redefinir senha'}
        </button>
      </form>

      <a href="/">Voltar para o login</a>
    </>
  );
}
