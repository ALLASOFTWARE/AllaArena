import React, { useState } from 'react';
import { ArrowLeft, Lock } from 'lucide-react';

import './acessos.css';
import Modal from '../Modal.jsx';

// Estrutura comum das telas de um perfil e de uma pessoa.
export function TelaAcesso({ backLabel, title, subtitle, action, lockReason, feedback, changed, busy, onBack, children }) {
  const [leaving, setLeaving] = useState(false);

  return (
    <div className="record-page access-page">
      <div className="record-back">
        <button type="button" disabled={busy} onClick={() => (changed ? setLeaving(true) : onBack())}>
          <ArrowLeft size={18} aria-hidden="true" /> {backLabel}
        </button>
      </div>

      <div className="record-heading access-heading">
        <div><h2>{title}</h2><p>{subtitle}</p></div>
        {action}
      </div>

      {lockReason && <p className="access-lock"><Lock size={16} aria-hidden="true" /> {lockReason}</p>}
      {feedback && <p className={`financial-feedback ${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.text}</p>}

      {children}

      {leaving && (
        <Modal title="Sair sem salvar?" size="small" onClose={() => setLeaving(false)} footer={(
          <>
            <button type="button" className="secondary" onClick={() => setLeaving(false)}>Continuar editando</button>
            <button type="button" onClick={onBack}>Sair sem salvar</button>
          </>
        )}>
          <p>As mudanças feitas aqui serão perdidas.</p>
        </Modal>
      )}
    </div>
  );
}

export function BarraSalvar({ count, note, blocked = false, busy, onDiscard, onSave }) {
  if (count === 0) return null;
  return (
    <div className="bill-selection access-save">
      <div role="status">
        <strong>{count} {count === 1 ? 'mudança' : 'mudanças'}</strong>
        <span>{note}</span>
      </div>
      <div>
        <button type="button" className="secondary" disabled={busy} onClick={onDiscard}>Descartar</button>
        <button type="button" disabled={busy || blocked} onClick={onSave}>{busy ? 'Salvando...' : 'Salvar'}</button>
      </div>
    </div>
  );
}

export function accessError(error) {
  if (!error?.status) return 'Sem resposta do servidor. Atualize a tela e confira antes de tentar de novo.';
  if (error.status === 403) return 'O servidor não autorizou a mudança. Pode haver permissões que você não tem ou este ser o último proprietário ativo.';
  if (error.status === 404) return 'O cadastro não foi encontrado. Atualize a tela.';
  return 'Não foi possível salvar. Atualize a tela e tente de novo.';
}
