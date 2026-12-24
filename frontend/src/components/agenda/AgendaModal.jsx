import React, { useState } from 'react';
import Modal from '../Modal.jsx';

export default function AgendaModal({
  title, children, onClose, onSuccess, action,
  label = 'Salvar',
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;

    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');

    try {
      const result = await action(data);
      onSuccess(result);
    } catch (e) {
      setError(e.detail || e.message || 'Não foi possível concluir.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={title} busy={busy} onClose={onClose}>
      <form className="agenda-form" onSubmit={submit}>
        <fieldset disabled={busy}>
          {children}
        </fieldset>

        {error && <p role="alert" className="agenda-error">{error}</p>}

        <div className="agenda-actions">
          <button type="button" className="secondary"
            disabled={busy} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" disabled={busy}>
            {busy ? 'Processando...' : label}
          </button>
        </div>
      </form>
    </Modal>
  );
}
