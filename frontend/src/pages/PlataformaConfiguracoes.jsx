import Modal from '../components/Modal.jsx';

import React, { useState } from 'react';

import plataformaService from '../services/plataformaService.js';

import CampoInput from '../components/CampoInput.jsx';

export default function PlataformaConfiguracoes({
  user,
  csrf,
  onSessionEnded,
}) {
  const [dialog, setDialog] = useState(null);
  const [currentPassword, setCurrentPassword] =
    useState('');

  const [newPassword, setNewPassword] =
    useState('');

  const [confirmPassword, setConfirmPassword] =
    useState('');

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  // Alterar senha

  async function changePassword(event) {
    event.preventDefault();

    if (saving) return;

    setMessage('');

    if (newPassword.length < 12) {
      setMessage(
        'A nova senha deve possuir pelo menos 12 caracteres.'
      );

      return;
    }

    if (newPassword !== confirmPassword) {
      setMessage(
        'As senhas informadas não coincidem.'
      );

      return;
    }

    if (currentPassword === newPassword) {
      setMessage(
        'A nova senha deve ser diferente da senha atual.'
      );

      return;
    }

    setSaving(true);

    try {
      await plataformaService.changePassword(
        {
          currentPassword,
          newPassword,
        },
        csrf
      );

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

      onSessionEnded(
        'Senha alterada com sucesso. Entre novamente.'
      );
    } catch {
      setMessage(
        'Não foi possível alterar a senha. Verifique os dados informados.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {/* Informações da conta */}

      <section>
        <h2>Minha conta</h2>

        <p>
          Informações da sua conta administrativa.
        </p>

        <p>
          <strong>Nome:</strong> {user.name}
        </p>

        {user.email && (
          <p>
            <strong>E-mail:</strong> {user.email}
          </p>
        )}

        <p>
          <strong>Perfil:</strong> Superadministrador
        </p>
      </section>

      {/* Segurança */}

      <><button type="button" className="secondary" disabled={saving} onClick={() => setDialog('changePassword')}>Alterar senha</button>
        {dialog === 'changePassword' && <Modal title="Alterar senha" busy={saving} onClose={() => setDialog(null)}><form onSubmit={changePassword}>
        <h2>Segurança da conta</h2>

        <p>
          Altere sua senha de acesso à plataforma.
          Após a alteração, será necessário entrar
          novamente.
        </p>

        <CampoInput
          label="Senha atual"
          type="password"
          required
          autoComplete="current-password"
          value={currentPassword}
          disabled={saving}
          onChange={(event) =>
            setCurrentPassword(event.target.value)
          }
        />

        <CampoInput
          label="Nova senha"
          type="password"
          required
          minLength={12}
          autoComplete="new-password"
          value={newPassword}
          disabled={saving}
          onChange={(event) =>
            setNewPassword(event.target.value)
          }
        />

        <CampoInput
          label="Confirmar nova senha"
          type="password"
          required
          minLength={12}
          autoComplete="new-password"
          value={confirmPassword}
          disabled={saving}
          onChange={(event) =>
            setConfirmPassword(event.target.value)
          }
        />

        <button
          type="submit"
          disabled={saving}
        >
          {saving
            ? 'Alterando senha...'
            : 'Alterar senha e sair'}
        </button>

        <p role="status">{message}</p>
      </form></Modal>}</>
    </>
  );
}
