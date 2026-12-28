import React, { useState } from 'react';

import arenaService from '../../services/arenaService.js';
import { financialError } from '../../utils/financeiro.js';
import CampoInput from '../CampoInput.jsx';
import Modal from '../Modal.jsx';

export default function AlterarNomeArena({ csrf, currentName, onSaved, onClose }) {
  const [name, setName] = useState(currentName);
  const [fieldError, setFieldError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      setFieldError('Informe o nome da arena.');
      event.currentTarget.elements.name.focus();
      return;
    }

    setBusy(true);
    setError('');
    try {
      const { arena } = await arenaService.update({ name: name.trim() }, csrf);
      onSaved(arena);
    } catch (failure) {
      setError(financialError(failure, 'Não foi possível salvar. Verifique a conexão e tente de novo.'));
      setBusy(false);
    }
  }

  return (
    <Modal title="Nome da arena" size="small" busy={busy} onClose={onClose}>
      <form className="settings-form" onSubmit={submit} noValidate>
        <CampoInput
          label="Nome da arena" name="name" required maxLength={200} value={name} error={fieldError} disabled={busy}
          onChange={event => { setName(event.target.value); setFieldError(''); }}
        />
        {error && <p className="financial-feedback error" role="alert">{error}</p>}
        <div className="financial-actions">
          <button type="button" className="secondary" disabled={busy} onClick={onClose}>Cancelar</button>
          <button type="submit" disabled={busy}>{busy ? 'Salvando...' : 'Salvar nome'}</button>
        </div>
      </form>
    </Modal>
  );
}
