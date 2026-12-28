import React, { useEffect, useMemo, useState } from 'react';

import usuarioService from '../../services/usuarioService.js';
import {
  PERMISSION_LIMIT, assignableRoles, effectivePermissions, hasPermission, permissionChanges, personLockReason, roleLabel,
} from '../../utils/permissoes.js';

import Modal from '../Modal.jsx';
import EditorPermissoes from './EditorPermissoes.jsx';
import { BarraSalvar, TelaAcesso, accessError } from './TelaAcesso.jsx';

function TrocarPerfil({ person, currentKind, roles, busy, error, onSave, onClose }) {
  const [roleId, setRoleId] = useState('');
  return (
    <Modal title="Trocar perfil" size="small" busy={busy} onClose={onClose} footer={(
      <>
        <button type="button" className="secondary" disabled={busy} onClick={onClose}>Cancelar</button>
        <button type="button" disabled={busy || !roleId} onClick={() => onSave(roles.find(role => role.id === roleId))}>{busy ? 'Salvando...' : 'Trocar perfil'}</button>
      </>
    )}>
      <div className="bill-choice" role="group" aria-label={`Novo perfil de ${person.name}`}>
        <span className="bill-choice-label">{person.name} hoje é {roleLabel[currentKind] || currentKind}</span>
        <div>
          {roles.map(role => (
            <button type="button" key={role.id} disabled={busy} aria-pressed={roleId === role.id} onClick={() => setRoleId(role.id)}>
              {roleLabel[role.kind] || role.kind}
            </button>
          ))}
        </div>
      </div>
      <p>As regras individuais continuam valendo com o novo perfil. A pessoa vai precisar entrar de novo.</p>
      {error && <p className="financial-feedback error" role="alert">{error}</p>}
    </Modal>
  );
}

export default function PessoaAcesso({ user, csrf, person, roles, onBack, onSaved }) {
  const [access, setAccess] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [changingRole, setChangingRole] = useState(false);
  const [roleError, setRoleError] = useState('');

  useEffect(() => {
    let active = true;
    setFailed(false);
    usuarioService.getPermissions(person.id)
      .then(({ user: result }) => {
        if (!active) return;
        const fromRole = new Set(result.role.permissions.map(item => item.permission));
        const effective = effectivePermissions(fromRole, result.permissions);
        setAccess({
          kind: result.role.kind,
          fromRole,
          effective,
          individual: new Set(result.permissions.map(item => item.permission)),
        });
        setSelected(effective);
      })
      .catch(() => {
        if (!active) return;
        setAccess(null);
        setFailed(true);
      });
    return () => { active = false; };
  }, [person.id, revision]);

  const changes = useMemo(() => (access ? permissionChanges(access.effective, selected) : []), [access, selected]);
  const kind = access?.kind ?? person.role?.kind;
  const roleName = roleLabel[kind] || kind;
  const lockReason = access ? personLockReason(user, { ...person, role: { kind } }, [...access.effective]) : '';
  const roleChoices = assignableRoles(user, roles).filter(role => role.kind !== kind);
  const excess = changes.length - PERMISSION_LIMIT;

  function change(next) {
    setFeedback(null);
    setSelected(next);
  }

  // Mostra a regra individual gravada e a que será criada ao salvar.
  function note(key) {
    const changed = access.effective.has(key) !== selected.has(key);
    if (!access.individual.has(key) && !changed) return '';
    if (selected.has(key) === access.fromRole.has(key)) return 'Regra individual, igual ao perfil';
    return selected.has(key) ? 'Liberada só para esta pessoa' : 'Bloqueada só para esta pessoa';
  }

  async function save() {
    if (busy || lockReason || !changes.length || excess > 0) return;
    setBusy(true);
    setFeedback(null);
    try {
      await usuarioService.updatePermissions(person.id, changes, csrf);
      setAccess(previous => ({
        ...previous,
        effective: selected,
        individual: new Set([...previous.individual, ...changes.map(item => item.permission)]),
      }));
      setFeedback({ type: 'success', text: `Acesso de ${person.name} salvo. A pessoa precisa entrar de novo no sistema.` });
    } catch (error) {
      setFeedback({ type: 'error', text: accessError(error) });
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(role) {
    if (busy || !role) return;
    setBusy(true);
    setRoleError('');
    try {
      await usuarioService.changeRole(person.id, role.id, csrf);
      setChangingRole(false);
      setFeedback({ type: 'success', text: `${person.name} agora é ${roleLabel[role.kind] || role.kind}. A pessoa precisa entrar de novo no sistema.` });
      setRevision(previous => previous + 1);
      onSaved();
    } catch (error) {
      setRoleError(accessError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <TelaAcesso
      backLabel="Todas as pessoas"
      title={person.name}
      subtitle={`${roleName}${person.active ? '' : ', usuário inativo'}`}
      action={access && !lockReason && roleChoices.length > 0 && (
        <button type="button" className="secondary" disabled={busy || changes.length > 0} onClick={() => { setRoleError(''); setChangingRole(true); }}>Trocar perfil</button>
      )}
      lockReason={lockReason}
      feedback={feedback}
      changed={changes.length > 0}
      busy={busy}
      onBack={onBack}
    >
      {failed ? (
        <section className="bill-card"><div className="financial-empty">
          <strong>O acesso não carregou</strong>
          <p role="alert">Verifique a conexão.</p>
          <button type="button" className="secondary" onClick={() => setRevision(previous => previous + 1)}>Tentar de novo</button>
        </div></section>
      ) : !access ? (
        <section className="bill-card"><p className="financial-empty" role="status">Carregando...</p></section>
      ) : (
        <EditorPermissoes
          selected={selected}
          onChange={change}
          readOnly={Boolean(lockReason) || busy}
          canChange={key => hasPermission(user, key)}
          note={note}
        />
      )}
      <BarraSalvar
        count={changes.length}
        note={excess > 0 ? `Salve no máximo ${PERMISSION_LIMIT} mudanças por vez.` : `Valem só para ${person.name}, que vai precisar entrar de novo.`}
        blocked={excess > 0}
        busy={busy}
        onDiscard={() => change(access.effective)}
        onSave={save}
      />
      {changingRole && (
        <TrocarPerfil person={person} currentKind={kind} roles={roleChoices} busy={busy} error={roleError} onSave={changeRole} onClose={() => setChangingRole(false)} />
      )}
    </TelaAcesso>
  );
}
