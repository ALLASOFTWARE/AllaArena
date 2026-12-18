import { api } from './api.js';

function request(method, body, csrf) {
  return {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrf,
    },
    body: JSON.stringify(body),
  };
}

const clienteService = {
  list(page = 1, search = '') {
    return api(
      `/clients?page=${page}&search=${encodeURIComponent(search)}`
    );
  },

  // A API valida a permissão e a arena do cliente consultado.
  get(id) {
    return api(`/clients/${encodeURIComponent(id)}`);
  },

  create(data, csrf) {
    return api('/clients', request('POST', data, csrf));
  },

  update(id, data, csrf) {
    return api(`/clients/${id}`, request('PATCH', data, csrf));
  },

  changeStatus(id, active, csrf) {
    return api(`/clients/${id}`, request('PATCH', { active }, csrf));
  },
};

export default clienteService;