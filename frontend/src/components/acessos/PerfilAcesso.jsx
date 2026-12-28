import React, { useState } from 'react';

import usuarioService from '../../services/usuarioService.js';
import {
  PERMISSION_LIMIT, hasPermission, permissionChanges, roleLabel, roleLockReason,
} from '../../utils/permissoes.js';

import EditorPermissoes from './EditorPermissoes.jsx';
import { BarraSalvar, TelaAcesso, accessError } from './TelaAcesso.jsx';

export default function PerfilAcesso({ user, csrf, role, memberCount, onBack, onSaved }) {
  const [saved, setSaved] = useState(() => new Set(role.permissions.map(item => item.permission)));
  const [selected, setSelected] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const name = roleLabel[role.kind] || role.kind;
  const lockReason = roleLockReason(user, role);
  const count = permissionChanges(saved, selected).length;
  const excess = selected.size - PERMISSION_LIMIT;
  const people = memberCount === 1 ? '1 pessoa' : `${memberCount} pessoas`;

  function change(next) {
    setFeedback(null);
    setSelected(next);
  }

  async function save() {
    if (busy || lockReason || excess > 0) return;
    setBusy(true);
    setFeedback(null);
    try {
      await usuarioService.updateRolePermissions(role.id, [...selected], csrf);
      setSaved(selected);
      setFeedback({
        type: 'success',
        text: `Perfil ${name} salvo.${memberCount ? ' Quem usa este perfil precisa entrar de novo no sistema.' : ''}`,
      });
      onSaved();
    } catch (error) {
      setFeedback({ type: 'error', text: accessError(error) });
    } finally {
      setBusy(false);
    }
  }

  let note = 'Ninguém usa este perfil ainda.';
  if (excess > 0) note = `O limite é de ${PERMISSION_LIMIT} permissões por perfil. Desmarque ${excess} para salvar.`;
  else if (memberCount) note = `${people} ${memberCount === 1 ? 'vai' : 'vão'} precisar entrar de novo.`;

  return (
    <TelaAcesso
      backLabel="Todos os perfis"
      title={name}
      subtitle={memberCount ? `${people} com este perfil` : 'Ninguém com este perfil'}
      lockReason={lockReason}
      feedback={feedback}
      changed={count > 0}
      busy={busy}
      onBack={onBack}
    >
      <EditorPermissoes
        selected={selected}
        onChange={change}
        readOnly={Boolean(lockReason) || busy}
        canChange={key => hasPermission(user, key)}
      />
      <BarraSalvar count={count} note={note} blocked={excess > 0} busy={busy} onDiscard={() => change(saved)} onSave={save} />
    </TelaAcesso>
  );
}
