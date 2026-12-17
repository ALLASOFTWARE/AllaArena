
import React from 'react';

import { useNavigate } from 'react-router-dom';

import {
  ShieldAlert,
  ArrowLeft,
} from 'lucide-react';

import {
  arenaPaths,
  platformPaths,
} from '../routes/paths.js';

export default function AcessoNegado({
  platform = false,
}) {
  const navigate = useNavigate();

  function returnToDashboard() {
    navigate(
      platform
        ? platformPaths.overview
        : arenaPaths.overview,
      { replace: true }
    );
  }

  return (
    <section className="access-denied">
      <div className="access-denied-icon">
        <ShieldAlert size={36} />
      </div>

      <span className="access-denied-code">
        403
      </span>

      <h2>Acesso negado</h2>

      <p>
        Você não possui as permissões necessárias
        para acessar esta página.
      </p>

      <p>
        Caso precise desse acesso, entre em contato
        com o administrador responsável.
      </p>

      <button
        type="button"
        onClick={returnToDashboard}
      >
        <ArrowLeft size={18} />

        Voltar ao painel
      </button>
    </section>
  );
}
