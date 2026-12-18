
import React, { useEffect, useState } from 'react';

import Modal from '../components/Modal.jsx';
import { Plus, Search, MoreHorizontal, UsersRound } from 'lucide-react';
import usuarioService from '../services/usuarioService.js';

import CampoInput from '../components/CampoInput.jsx';
import CampoSelect from '../components/CampoSelect.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

import {
  roleLabel,
  hasPermission,
} from '../utils/permissoes.js';

const initialForm = {
  name: '',
  email: '',
  password: '',
  roleId: '',
};

export default function Usuarios({ user, csrf }) {
  // Permissões

  const canRead = hasPermission(user, 'users.read');
  const canManage = hasPermission(user, 'users.manage');

  // Listagem

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  // Cadastro

  const [form, setForm] = useState({ ...initialForm });

  // Edição

  const [creating, setCreating] = useState(false);
  const [confirmUser, setConfirmUser] = useState(null);
  const [editing, setEditing] = useState(null);

  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
  });

  // Controle da interface

  const [loading, setLoading] = useState(canRead);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  // Carregamento de usuários e perfis

  async function loadUsers(
    targetPage = page,
    term = appliedSearch
  ) {
    if (!canRead) return;

    setLoading(true);

    try {
      const [userResult, roleResult] = await Promise.all([
        usuarioService.list(targetPage, term),
        usuarioService.listRoles(),
      ]);

      setUsers(userResult.users);
      setRoles(roleResult.roles);

      setPage(userResult.page);
      setHasMore(userResult.hasMore);
      setAppliedSearch(term);
    } catch {
      setMessage('Não foi possível carregar os usuários.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (canRead) {
      loadUsers(1, '');
    }
  }, [user.id, user.arena.id, canRead]);

  // Busca

  function handleSearch(event) {
    event.preventDefault();

    setMessage('');
    loadUsers(1, search);
  }

  // Atualização dos campos

  function updateForm(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function updateEditForm(event) {
    const { name, value } = event.target;

    setEditForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  // Cadastro de usuário

  async function addUser(event) {
    event.preventDefault();

    if (!canRead || !canManage || saving) return;

    setSaving(true);
    setMessage('');

    try {
      await usuarioService.create(form, csrf);

      setForm({ ...initialForm });
      setCreating(false);
      setMessage('Usuário cadastrado.');

      await loadUsers();
    } catch {
      setMessage(
        'Não foi possível cadastrar o usuário. Verifique o limite da assinatura e os dados.'
      );
    } finally {
      setSaving(false);
    }
  }

  // Ativação e inativação

  async function toggleUser(item) {
    if (
      !canRead ||
      !canManage ||
      saving ||
      item.id === user.id
    ) {
      return;
    }

    setSaving(true);
    setMessage('');

    try {
      await usuarioService.changeStatus(
        item.id,
        !item.active,
        csrf
      );

      setConfirmUser(null);
      setMessage(
        item.active
          ? 'Usuário inativado.'
          : 'Usuário ativado.'
      );

      await loadUsers();
    } catch {
      setMessage(
        'Não foi possível alterar o acesso do usuário.'
      );
    } finally {
      setSaving(false);
    }
  }

  // Iniciar edição

  function startEditingUser(item) {
    if (
      !canRead ||
      !canManage ||
      item.id === user.id
    ) {
      return;
    }

    setEditing(item.id);

    setEditForm({
      name: item.name,
      email: item.email,
    });

    setMessage('');
  }

  // Cancelar edição

  function cancelEditing() {
    setEditing(null);

    setEditForm({
      name: '',
      email: '',
    });
  }

  // Salvar edição

  async function saveUser(event) {
    event.preventDefault();

    if (
      !canRead ||
      !canManage ||
      !editing ||
      editing === user.id ||
      saving
    ) {
      return;
    }

    setSaving(true);
    setMessage('');

    try {
      await usuarioService.update(
        editing,
        editForm,
        csrf
      );

      cancelEditing();

      setMessage('Usuário atualizado.');

      await loadUsers();
    } catch {
      setMessage(
        'Não foi possível atualizar o usuário.'
      );
    } finally {
      setSaving(false);
    }
  }

  // Controle de acesso

  if (!canRead) {
    return (
      <section>
        <h2>Acesso negado</h2>

        <p>
          Você não possui permissão para consultar usuários.
        </p>
      </section>
    );
  }

  return (
    <>
      <div className="directory-page">
        {canManage && <button className="directory-primary" type="button" onClick={() => { setMessage(''); setCreating(true); }}><Plus size={18}/> Novo usuário</button>}
        <form className="directory-filter" onSubmit={handleSearch}>
          <div className="directory-search"><Search size={18}/><input aria-label="Buscar por nome ou e-mail" placeholder="Buscar por nome ou e-mail" value={search} maxLength={100} onChange={event => setSearch(event.target.value)}/></div>
          <button type="submit" disabled={loading || saving}>Buscar</button>
        </form>
        <section className="directory-list" aria-label="Lista de usuários">
          <div className="directory-list-heading"><div><h2>Usuários cadastrados</h2><p>Gerencie quem acessa a arena.</p></div><UsersRound size={20}/></div>
          {loading ? <p className="directory-empty">Carregando usuários...</p> : users.length === 0 ? <div className="directory-empty"><UsersRound size={24}/><strong>Nenhum usuário encontrado</strong><span>Experimente outra busca.</span></div> : <>
            <div className="directory-columns"><span>Usuário</span><span>Perfil</span><span>Situação</span><span>Ações</span></div>
            <ul className="directory-rows">{users.map(item => <li key={item.id} className="directory-row">
              <div className="directory-person"><span className="directory-avatar"><UsersRound size={19}/></span><div><strong>{item.name}{item.id === user.id && ' (Você)'}</strong><small>{item.email || '—'}</small></div></div>
              <span className="directory-meta" data-label="Perfil">{roleLabel[item.role?.kind] || item.role?.kind || 'Perfil não informado'}</span>
              <div className="directory-status"><StatusBadge status={item.active}/></div>
              {canManage && item.id !== user.id && <details className="directory-menu"><summary aria-label={`Ações para ${item.name}`}><MoreHorizontal size={20}/></summary><div><button type="button" disabled={saving} onClick={event => { event.currentTarget.closest('details').open = false; startEditingUser(item); }}>Editar</button><button type="button" disabled={saving} onClick={event => { event.currentTarget.closest('details').open = false; setConfirmUser(item); }}>{item.active ? 'Inativar' : 'Ativar'}</button></div></details>}
            </li>)}</ul>
          </>}
          <PaginacaoLista page={page} hasMore={hasMore} loading={loading || saving} onPageChange={targetPage => loadUsers(targetPage)}/>
        </section>
      </div>

      {/* Edição de usuários */}

      {canManage && editing && (
        <Modal title="Editar usuário" busy={saving} onClose={cancelEditing}>
        {message && <p role="status">{message}</p>}
        <form onSubmit={saveUser}>
          <h2>Editar usuário</h2>

          <CampoInput
            label="Nome"
            name="name"
            required
            value={editForm.name}
            onChange={updateEditForm}
          />

          <CampoInput
            label="E-mail"
            name="email"
            type="email"
            required
            value={editForm.email}
            onChange={updateEditForm}
          />

          <button type="submit" disabled={saving}>
            {saving
              ? 'Salvando...'
              : 'Salvar alterações'}
          </button>

          <button
            type="button"
            className="secondary"
            disabled={saving}
            onClick={cancelEditing}
          >
            Cancelar
          </button>
        </form>
        </Modal>
      )}

      {/* Cadastro de usuários */}

      {canManage && creating && (
        <Modal title="Cadastrar usuário" busy={saving} onClose={() => setCreating(false)}>
        {message && <p role="status">{message}</p>}
        <form onSubmit={addUser}>
          <h2>Cadastrar usuário</h2>

          <CampoInput
            label="Nome"
            name="name"
            required
            value={form.name}
            onChange={updateForm}
          />

          <CampoInput
            label="E-mail"
            name="email"
            type="email"
            required
            value={form.email}
            onChange={updateForm}
          />

          <CampoInput
            label="Senha inicial"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            value={form.password}
            onChange={updateForm}
          />

          <CampoSelect
            label="Perfil"
            name="roleId"
            required
            value={form.roleId}
            onChange={updateForm}
            placeholder="Selecione um perfil"
            options={roles.map((role) => ({
              value: role.id,
              label: roleLabel[role.kind] || role.kind,
            }))}
          />

          <button
            type="submit"
            disabled={saving || loading}
          >
            {saving
              ? 'Cadastrando...'
              : 'Cadastrar usuário'}
          </button>
        </form>
        </Modal>
      )}
      {confirmUser && <Modal title={confirmUser.active ? 'Inativar usuário' : 'Ativar usuário'} busy={saving} onClose={() => setConfirmUser(null)} footer={<><button type="button" className="secondary" disabled={saving} onClick={() => setConfirmUser(null)}>Cancelar</button><button type="button" disabled={saving} onClick={() => toggleUser(confirmUser)}>Confirmar</button></>}><p>Confirmar alteração de acesso para {confirmUser.name}?</p>{message && <p role="status">{message}</p>}</Modal>}
      <p role="status">{message}</p>
    </>
  );
}
