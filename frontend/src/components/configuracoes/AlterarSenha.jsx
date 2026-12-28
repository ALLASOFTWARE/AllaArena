import React, { useState } from 'react';

import authService from '../../services/authService.js';
import CampoInput from '../CampoInput.jsx';
import Modal from '../Modal.jsx';

const emptyForm = { currentPassword: '', newPassword: '', confirmPassword: '' };

function validate({ currentPassword, newPassword, confirmPassword }) {
  const errors = {};
  if (!currentPassword) errors.currentPassword = 'Informe a senha atual.';
  if (newPassword.length < 12) errors.newPassword = 'Use pelo menos 12 caracteres.';
  else if (newPassword === currentPassword) errors.newPassword = 'Escolha uma senha diferente da atual.';
  if (confirmPassword !== newPassword) errors.confirmPassword = 'As senhas não são iguais.';
  return errors;
}

export default function AlterarSenha({ csrf, onClose, onSessionEnded }) {
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function change({ target: { name, value } }) {
    setForm(previous => ({ ...previous, [name]: value }));
    setErrors(previous => ({ ...previous, [name]: undefined }));
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;

    const found = validate(form);
    setErrors(found);
    setError('');
    const [first] = Object.keys(found);
    if (first) {
      event.currentTarget.elements[first]?.focus();
      return;
    }

    setBusy(true);
    try {
      await authService.changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword }, csrf);
      onSessionEnded();
    } catch (failure) {
      if (failure.status === 429) setError('Muitas tentativas. Aguarde um pouco e tente de novo.');
      else if (failure.status === 400) setError('A senha não foi alterada. Confira a senha atual.');
      else setError('Não foi possível confirmar a troca. Se a senha atual não funcionar mais, use a nova.');
      setBusy(false);
    }
  }

  const field = name => ({ name, type: 'password', required: true, maxLength: 1024, value: form[name], error: errors[name], disabled: busy, onChange: change });

  return (
    <Modal title="Alterar senha" size="small" busy={busy} onClose={onClose}>
      <form className="settings-form" onSubmit={submit} noValidate>
        <CampoInput label="Senha atual" autoComplete="current-password" {...field('currentPassword')} />
        <CampoInput label="Nova senha (mínimo de 12 caracteres)" autoComplete="new-password" {...field('newPassword')} />
        <CampoInput label="Repita a nova senha" autoComplete="new-password" {...field('confirmPassword')} />
        <p>Você vai sair do sistema em todos os aparelhos e entrar de novo com a nova senha.</p>
        {error && <p className="financial-feedback error" role="alert">{error}</p>}
        <div className="financial-actions">
          <button type="button" className="secondary" disabled={busy} onClick={onClose}>Cancelar</button>
          <button type="submit" disabled={busy}>{busy ? 'Alterando...' : 'Alterar senha'}</button>
        </div>
      </form>
    </Modal>
  );
}
