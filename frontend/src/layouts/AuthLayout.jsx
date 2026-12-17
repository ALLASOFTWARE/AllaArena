
import React from 'react';

export default function AuthLayout({ children }) {
  return (
    <div className="auth-layout">
      <aside className="auth-brand-panel">
        <div className="auth-brand">
          <div className="brand-symbol">A</div>

          <div className="brand-name">
            alla<span>arena</span>
          </div>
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
            alla<span>arena</span>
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
