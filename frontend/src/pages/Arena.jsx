import Modal from '../components/Modal.jsx';

import React, { useState } from 'react';

import arenaService from '../services/arenaService.js';
import authService from '../services/authService.js';

import DayUsePreco from '../components/comandas/DayUsePreco.jsx';
import CampoInput from '../components/CampoInput.jsx';

import { hasPermission } from '../utils/permissoes.js';

export default function Arena({
  user,
  csrf,
  onArenaUpdated,
  onSessionEnded,
}) {
  const canEdit = hasPermission(user, 'arena.edit');

  // Dados da arena

  const [dialog, setDialog] = useState(null);
  const [arenaName, setArenaName] = useState(
    user.arena.name
  );

  // Alteração de senha

  const [currentPassword, setCurrentPassword] =
    useState('');

  const [newPassword, setNewPassword] =
    useState('');

  const [confirmPassword, setConfirmPassword] =
    useState('');

  // Controle da interface

  const [savingArena, setSavingArena] = useState(false);

  const [savingPassword, setSavingPassword] =
    useState(false);

  const [arenaMessage, setArenaMessage] = useState('');

  const [passwordMessage, setPasswordMessage] =
    useState('');

  // Atualizar dados da arena

  async function saveArena(event) {
    event.preventDefault();

    if (!canEdit || savingArena) return;

    const name = arenaName.trim();

    if (!name) {
      setArenaMessage('Informe o nome da arena.');
      return;
    }

    setSavingArena(true);
    setArenaMessage('');

    try {
      const result = await arenaService.update(
        { name },
        csrf
      );

      onArenaUpdated(result.arena);

      setArenaName(result.arena.name);

      setArenaMessage(
        'Dados da arena atualizados com sucesso.'
      );
    } catch {
      setArenaMessage(
        'Não foi possível atualizar a arena.'
      );
    } finally {
      setSavingArena(false);
    }
  }

  // Alterar senha

  async function changePassword(event) {
    event.preventDefault();

    if (savingPassword) return;

    setPasswordMessage('');

    if (newPassword.length < 12) {
      setPasswordMessage(
        'A nova senha deve possuir pelo menos 12 caracteres.'
      );

      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordMessage(
        'As senhas informadas não coincidem.'
      );

      return;
    }

    if (currentPassword === newPassword) {
      setPasswordMessage(
        'A nova senha deve ser diferente da senha atual.'
      );

      return;
    }

    setSavingPassword(true);

    try {
      await authService.changePassword(
        {
          currentPassword,
          newPassword,
        },
        csrf
      );

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

      onSessionEnded();
    } catch {
      setPasswordMessage(
        'Não foi possível alterar a senha. Verifique os dados informados.'
      );
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <>
      {/* Dados da arena */}

      <section>
        <h2>Informações da arena</h2>

        <p>
          Consulte as informações do seu ambiente
          de trabalho.
        </p>

        <p>
          <strong>Nome:</strong> {user.arena.name}
        </p>

        {user.arena.slug && (
          <p>
            <strong>Identificador:</strong>{' '}
            {user.arena.slug}
          </p>
        )}
      </section>

      {canEdit && hasPermission(user, 'sales.read') && <DayUsePreco csrf={csrf} />}

      {/* Configurações da arena */}

      {canEdit && (
        <><button type="button" className="secondary" disabled={savingArena} onClick={() => setDialog('saveArena')}>Editar arena</button>
        {dialog === 'saveArena' && <Modal title="Editar arena" busy={savingArena} onClose={() => setDialog(null)}><form onSubmit={saveArena}>
          <h2>Dados da arena</h2>

          <CampoInput
            label="Nome da arena"
            required
            maxLength={200}
            value={arenaName}
            disabled={savingArena}
            onChange={(event) =>
              setArenaName(event.target.value)
            }
          />

          <button
            type="submit"
            disabled={savingArena}
          >
            {savingArena
              ? 'Salvando...'
              : 'Salvar alterações'}
          </button>

          <p role="status">{arenaMessage}</p>
        </form></Modal>}</>
      )}

      {/* Alteração de senha */}

      <><button type="button" className="secondary" disabled={savingPassword} onClick={() => setDialog('changePassword')}>Alterar senha</button>
        {dialog === 'changePassword' && <Modal title="Alterar senha" busy={savingPassword} onClose={() => setDialog(null)}><form onSubmit={changePassword}>
        <h2>Alterar senha</h2>

        <p>
          Após alterar sua senha, será necessário
          entrar novamente no sistema.
        </p>

        <CampoInput
          label="Senha atual"
          type="password"
          required
          autoComplete="current-password"
          value={currentPassword}
          disabled={savingPassword}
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
          disabled={savingPassword}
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
          disabled={savingPassword}
          onChange={(event) =>
            setConfirmPassword(event.target.value)
          }
        />

        <button
          type="submit"
          disabled={savingPassword}
        >
          {savingPassword
            ? 'Alterando senha...'
            : 'Alterar senha e sair'}
        </button>

        <p role="status">{passwordMessage}</p>
      </form></Modal>}</>
    </>
  );
}
