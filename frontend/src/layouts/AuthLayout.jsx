
import React from 'react';

import logoFundoClaro from '../assets/brand/logo-principal-fundo-claro.svg';
import logoFundoEscuro from '../assets/brand/logo-principal-fundo-escuro.svg';

export default function AuthLayout({ children }) {
  return (
    <div className="auth-layout">
      <aside className="auth-brand-panel">
        <div className="auth-brand">
          <img src={logoFundoEscuro} alt="Alla Arena" />
        </div>

        <div className="auth-presentation">
          <span className="auth-eyebrow">
            GESTÃO ESPORTIVA
          </span>

          <h1>
            Sua arena.
            <br />
            Sua gestão.
            <br />
            <span>Tudo conectado.</span>
          </h1>

          <p>
            Uma plataforma para organizar sua
            operação, simplificar processos e
            acompanhar o crescimento da sua arena.
          </p>
        </div>

        <div className="auth-brand-footer">
          Alla Arena — Gestão inteligente
        </div>
      </aside>

      <div className="auth-form-panel">
        <div className="auth-form-container">

          <div className="auth-mobile-brand">
            <img src={logoFundoClaro} alt="Alla Arena" />
          </div>

          {children}

          <footer className="auth-footer">
            © {new Date().getFullYear()} Alla Arena
          </footer>
        </div>
      </div>
    </div>
  );
}
