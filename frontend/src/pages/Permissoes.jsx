import Modal from '../components/Modal.jsx';
import React, { useEffect, useRef, useState } from 'react';

import usuarioService from '../services/usuarioService.js';

import CampoSelect from '../components/CampoSelect.jsx';

import {
  roleLabel,
  permissionLabel,
  hasPermission,
} from '../utils/permissoes.js';

export default function Permissoes({ user, csrf }) {
  // Controle de acesso

  const canManage =
    hasPermission(user, 'users.read') &&
    hasPermission(user, 'users.manage');

  // Dados da página

  const [dialog, setDialog] = useState(null);
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);

  // Permissões individuais

  const [permissionUser, setPermissionUser] = useState('');
  const [permission, setPermission] = useState('clients.read');
  const [allowed, setAllowed] = useState('true');
  const [overrides, setOverrides] = useState([]);

  // Alteração de perfil

  const [accessUser, setAccessUser] = useState('');
  const [newRole, setNewRole] = useState('');

  // Permissões dos perfis

  const [editRole, setEditRole] = useState('');
  const [rolePermissions, setRolePermissions] = useState([]);

  // Controle da interface

  const [loading, setLoading] = useState(true);
  const [loadingPermissions, setLoadingPermissions] =
    useState(false);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const permissionRequest = useRef(0);

  // Carregar usuários e perfis

  async function loadData() {
    if (!canManage) return;

    setLoading(true);

    try {
      const allUsers = [];

      let page = 1;
      let hasMore = true;

      while (hasMore) {
        const result = await usuarioService.list(page, '');

        allUsers.push(...result.users);

        hasMore = result.hasMore;
        page += 1;
      }

      const roleResult = await usuarioService.listRoles();

      setUsers(allUsers);
      setRoles(roleResult.roles);
    } catch {
      setMessage(
        'Não foi possível carregar os usuários e perfis.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (canManage) {
      loadData();
    }
  }, [user.id, user.arena.id, canManage]);

  // Opções dos campos

  const userOptions = users
    .filter((item) => item.id !== user.id)
    .map((item) => ({
      value: item.id,
      label: `${item.name} (${item.email})`,
    }));

  const roleOptions = roles.map((role) => ({
    value: role.id,
    label: roleLabel[role.kind] || role.kind,
  }));

  const permissionOptions = Object.entries(
    permissionLabel
  ).map(([value, label]) => ({
    value,
    label,
  }));

  // Carregar permissões individuais

  async function selectPermissionUser(id) {
    const requestId = ++permissionRequest.current;

    setPermissionUser(id);
    setOverrides([]);
    setMessage('');
    setLoadingPermissions(Boolean(id));

    if (!id) return;

    try {
      const result =
        await usuarioService.getPermissions(id);

      if (requestId === permissionRequest.current) {
        setOverrides(result.user.permissions);
      }
    } catch {
      if (requestId === permissionRequest.current) {
        setMessage(
          'Não foi possível carregar as permissões.'
        );
      }
    } finally {
      if (requestId === permissionRequest.current) {
        setLoadingPermissions(false);
      }
    }
  }

  // Salvar permissão individual

  async function changePermission(event) {
    event.preventDefault();

    if (
      !canManage ||
      !permissionUser ||
      permissionUser === user.id ||
      loadingPermissions ||
      saving
    ) {
      return;
    }

    setSaving(true);
    setMessage('');

    try {
      await usuarioService.updatePermissions(
        permissionUser,
        [
          {
            permission,
            allowed: allowed === 'true',
          },
        ],
        csrf
      );

      const result =
        await usuarioService.getPermissions(permissionUser);

      setOverrides(result.user.permissions);

      setMessage('Permissão atualizada.');
    } catch {
      setMessage(
        'Não foi possível concluir a atualização da permissão.'
      );
    } finally {
      setSaving(false);
    }
  }

  // Alterar perfil de um usuário

  async function changeRole(event) {
    event.preventDefault();

    if (
      !canManage ||
      !accessUser ||
      accessUser === user.id ||
      !newRole ||
      saving
    ) {
      return;
    }

    setSaving(true);
    setMessage('');

    try {
      await usuarioService.changeRole(
        accessUser,
        newRole,
        csrf
      );

      setAccessUser('');
      setNewRole('');

      setMessage('Perfil do usuário atualizado.');

      await loadData();
    } catch {
      setMessage(
        'Não foi possível alterar o perfil do usuário.'
      );
    } finally {
      setSaving(false);
    }
  }

  // Selecionar perfil para edição

  function selectRole(id) {
    setEditRole(id);

    const selectedRole = roles.find(
      (role) => role.id === id
    );

    setRolePermissions(
      selectedRole?.permissions?.map(
        (item) => item.permission
      ) || []
    );
  }

  // Marcar ou desmarcar permissão

  function toggleRolePermission(permissionKey, checked) {
    setRolePermissions((previous) =>
      checked
        ? [...new Set([...previous, permissionKey])]
        : previous.filter(
            (item) => item !== permissionKey
          )
    );
  }

  // Salvar permissões do perfil

  async function saveRole(event) {
    event.preventDefault();

    if (!canManage || !editRole || saving) return;

    setSaving(true);
    setMessage('');

    try {
      await usuarioService.updateRolePermissions(
        editRole,
        rolePermissions,
        csrf
      );

      setMessage('Perfil atualizado.');

      await loadData();
    } catch {
      setMessage(
        'Não foi possível atualizar o perfil.'
      );
    } finally {
      setSaving(false);
    }
  }

  // Criar perfil de estoque

  async function addStockRole() {
    if (!canManage || saving) return;

    setSaving(true);
    setMessage('');

    try {
      await usuarioService.createStockRole(csrf);

      setMessage(
        'Perfil de estoque criado. Configure suas permissões.'
      );

      await loadData();
    } catch {
      setMessage(
        'Não foi possível criar o perfil de estoque.'
      );
    } finally {
      setSaving(false);
    }
  }

  // Controle de acesso

  if (!canManage) {
    return (
      <section>
        <h2>Acesso negado</h2>

        <p>
          Você não possui permissão para gerenciar
          perfis e permissões.
        </p>
      </section>
    );
  }

  if (loading) {
    return <p>Carregando usuários e perfis...</p>;
  }

  return (
    <>
      {/* Permissões individuais */}

      <button type="button" className="secondary" disabled={saving} onClick={() => { setMessage(''); setDialog('permission'); }}>Permissão individual</button>
      {dialog === 'permission' && <Modal title="Permissão individual" busy={saving} onClose={() => setDialog(null)}>
      {message && <p role="status">{message}</p>}
      <form onSubmit={changePermission}>
        <h2>Permissão individual</h2>

        <CampoSelect
          label="Usuário"
          required
          value={permissionUser}
          options={userOptions}
          disabled={saving}
          onChange={(event) =>
            selectPermissionUser(event.target.value)
          }
        />

        {loadingPermissions && (
          <p>Carregando permissões...</p>
        )}

        {permissionUser && !loadingPermissions && (
          <section>
            <h3>Permissões individuais cadastradas</h3>

            {overrides.length === 0 ? (
              <p>Nenhuma regra individual encontrada.</p>
            ) : (
              <ul>
                {overrides.map((item) => (
                  <li key={item.permission}>
                    {permissionLabel[item.permission] ||
                      item.permission}

                    {' — '}

                    {item.allowed
                      ? 'Permitido'
                      : 'Negado'}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <CampoSelect
          label="Permissão"
          value={permission}
          options={permissionOptions}
          placeholder=""
          disabled={saving}
          onChange={(event) =>
            setPermission(event.target.value)
          }
        />

        <CampoSelect
          label="Regra"
          value={allowed}
          placeholder=""
          disabled={saving}
          options={[
            {
              value: 'true',
              label: 'Permitir',
            },
            {
              value: 'false',
              label: 'Negar',
            },
          ]}
          onChange={(event) =>
            setAllowed(event.target.value)
          }
        />

        <button
          type="submit"
          disabled={
            saving ||
            loadingPermissions ||
            !permissionUser
          }
        >
          Salvar permissão
        </button>
      </form>
      </Modal>}

      {/* Alteração de perfil */}

      <button type="button" className="secondary" disabled={saving} onClick={() => { setMessage(''); setDialog('role'); }}>Alterar perfil do usuário</button>
      {dialog === 'role' && <Modal title="Alterar perfil do usuário" busy={saving} onClose={() => setDialog(null)}>
      {message && <p role="status">{message}</p>}
      <form onSubmit={changeRole}>
        <h2>Alterar perfil do usuário</h2>

        <CampoSelect
          label="Usuário"
          required
          value={accessUser}
          options={userOptions}
          disabled={saving}
          onChange={(event) =>
            setAccessUser(event.target.value)
          }
        />

        <CampoSelect
          label="Novo perfil"
          required
          value={newRole}
          options={roleOptions}
          disabled={saving}
          onChange={(event) =>
            setNewRole(event.target.value)
          }
        />

        <button
          type="submit"
          disabled={saving || !accessUser || !newRole}
        >
          Alterar perfil
        </button>
      </form>
      </Modal>}

      {/* Permissões dos perfis */}

      <button type="button" className="secondary" disabled={saving} onClick={() => { setMessage(''); setDialog('rolePermissions'); }}>Permissões do perfil</button>
      {dialog === 'rolePermissions' && <Modal title="Permissões do perfil" busy={saving} onClose={() => setDialog(null)}>
      {message && <p role="status">{message}</p>}
      <form onSubmit={saveRole}>
        <h2>Permissões do perfil</h2>

        <CampoSelect
          label="Perfil"
          required
          value={editRole}
          options={roleOptions}
          disabled={saving}
          onChange={(event) =>
            selectRole(event.target.value)
          }
        />

        {editRole && (
          <fieldset>
            <legend>Permissões</legend>

            {Object.entries(permissionLabel).map(
              ([key, label]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    disabled={saving}
                    checked={rolePermissions.includes(key)}
                    onChange={(event) =>
                      toggleRolePermission(
                        key,
                        event.target.checked
                      )
                    }
                  />

                  {label}
                </label>
              )
            )}
          </fieldset>
        )}

        <button
          type="submit"
          disabled={saving || !editRole}
        >
          Salvar perfil
        </button>
      </form>
      </Modal>}

      {/* Perfil de estoque */}

      {!roles.some((role) => role.kind === 'STOCK') && (
        <button
          type="button"
          className="secondary"
          disabled={saving}
          onClick={addStockRole}
        >
          Adicionar perfil de estoque
        </button>
      )}

      <p role="status">{message}</p>
    </>
  );
}
