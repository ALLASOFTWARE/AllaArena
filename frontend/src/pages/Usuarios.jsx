
import React, { useEffect, useState } from 'react';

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
      {/* Listagem de usuários */}

      <section>
        <h2>Usuários</h2>

        <form onSubmit={handleSearch}>
          <CampoInput
            label="Buscar por nome ou e-mail"
            placeholder="Pesquisar usuário..."
            value={search}
            maxLength={100}
            onChange={(event) =>
              setSearch(event.target.value)
            }
          />

          <button
            type="submit"
            disabled={loading || saving}
          >
            Buscar
          </button>
        </form>

        {loading ? (
          <p>Carregando usuários...</p>
        ) : users.length === 0 ? (
          <p>Nenhum usuário encontrado.</p>
        ) : (
          <ul>
            {users.map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong>

                {' — '}

                {roleLabel[item.role?.kind] ||
                  item.role?.kind ||
                  'Perfil não informado'}

                {' — '}

                <StatusBadge status={item.active} />

                {item.id === user.id && (
                  <span> (Você)</span>
                )}

                {canManage && item.id !== user.id && (
                  <>
                    <button
                      type="button"
                      className="secondary"
                      disabled={saving}
                      onClick={() => toggleUser(item)}
                    >
                      {item.active
                        ? 'Inativar'
                        : 'Ativar'}
                    </button>

                    <button
                      type="button"
                      className="secondary"
                      disabled={saving}
                      onClick={() =>
                        startEditingUser(item)
                      }
                    >
                      Editar
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        <PaginacaoLista
          page={page}
          hasMore={hasMore}
          loading={loading || saving}
          onPageChange={(targetPage) =>
            loadUsers(targetPage)
          }
        />
      </section>

      {/* Edição de usuários */}

      {canManage && editing && (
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
      )}

      {/* Cadastro de usuários */}

      {canManage && (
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
      )}

      <p role="status">{message}</p>
    </>
  );
}
