
import { api } from './api.js';

function request(method, body, csrf) {
  return {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrf,
    },
    ...(body !== undefined
      ? { body: JSON.stringify(body) }
      : {}),
  };
}

const usuarioService = {
  // Usuários

  list(page = 1, search = '') {
    return api(
      `/arena-admin/users?page=${page}&search=${encodeURIComponent(search)}`
    );
  },

  create(data, csrf) {
    return api(
      '/arena-admin/users',
      request('POST', data, csrf)
    );
  },

  update(id, data, csrf) {
    return api(
      `/arena-admin/users/${id}`,
      request('PATCH', data, csrf)
    );
  },

  changeStatus(id, active, csrf) {
    return api(
      `/arena-admin/users/${id}/access`,
      request('PATCH', { active }, csrf)
    );
  },

  changeRole(id, roleId, csrf) {
    return api(
      `/arena-admin/users/${id}/access`,
      request('PATCH', { roleId }, csrf)
    );
  },

  // Permissões individuais

  getPermissions(id) {
    return api(
      `/arena-admin/users/${id}/permissions`
    );
  },

  updatePermissions(id, permissions, csrf) {
    return api(
      `/arena-admin/users/${id}/permissions`,
      request('PUT', { permissions }, csrf)
    );
  },

  // Perfis de acesso

  listRoles() {
    return api('/arena-admin/roles');
  },

  updateRolePermissions(id, permissions, csrf) {
    return api(
      `/arena-admin/roles/${id}/permissions`,
      request('PUT', { permissions }, csrf)
    );
  },

  createStockRole(csrf) {
    return api('/arena-admin/roles/stock', {
      method: 'POST',
      headers: {
        'X-CSRF-Token': csrf,
      },
    });
  },
};

export default usuarioService;
