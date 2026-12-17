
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
  // Listar e buscar clientes

  list(page = 1, search = '') {
    return api(
      `/clients?page=${page}&search=${encodeURIComponent(search)}`
    );
  },

  // Cadastrar cliente

  create(data, csrf) {
    return api(
      '/clients',
      request('POST', data, csrf)
    );
  },

  // Atualizar cliente

  update(id, data, csrf) {
    return api(
      `/clients/${id}`,
      request('PATCH', data, csrf)
    );
  },

  // Ativar ou inativar cliente

  changeStatus(id, active, csrf) {
    return api(
      `/clients/${id}`,
      request('PATCH', { active }, csrf)
    );
  },
};

export default clienteService;
