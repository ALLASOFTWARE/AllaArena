import React from 'react';

import Modal from '../Modal.jsx';

// Janela com formulário. `saved` resume o que está gravado e aparece quando
// outra pessoa mudou os mesmos dados durante a edição.
export default function Formulario({
  title, size = 'small', action, busyLabel = 'Salvando...', secondary = 'Cancelar', disabled = false,
  state, saved, onSubmit, onClose, children,
}) {
  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const firstError = onSubmit();
    if (firstError) form.elements[firstError]?.focus();
  }

  return (
    <Modal title={title} size={size} busy={state.busy} onClose={onClose}>
      <form className="settings-form" onSubmit={submit} noValidate>
        {children}
        {state.error && (
          <div className="financial-feedback error" role="alert">
            {state.error}
            {state.conflict && saved && <p>Salvo agora: {saved}. O que você preencheu foi mantido.</p>}
          </div>
        )}
        <div className="financial-actions">
          <button type="button" className="secondary" disabled={state.busy} onClick={onClose}>{secondary}</button>
          <button type="submit" disabled={state.busy || disabled}>{state.busy ? busyLabel : action}</button>
        </div>
      </form>
    </Modal>
  );
}
