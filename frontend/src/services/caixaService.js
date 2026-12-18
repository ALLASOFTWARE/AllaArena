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

function query(params = {}) {
  return new URLSearchParams(
    Object.entries(params).filter(
      ([, value]) =>
        value !== undefined &&
        value !== null &&
        value !== ''
    )
  ).toString();
}

const caixaService = {
  // Cadastro de caixas

  listRegisters(page = 1, search = '') {
    return api(
      `/cash/registers?${query({ page, search })}`
    );
  },

  createRegister(data, csrf) {
    return api(
      '/cash/registers',
      request('POST', data, csrf)
    );
  },

  updateRegister(id, data, csrf) {
    return api(
      `/cash/registers/${id}`,
      request('PATCH', data, csrf)
    );
  },

  changeRegisterStatus(id, active, csrf) {
    return this.updateRegister(
      id,
      { active },
      csrf
    );
  },

  // Sessões de caixa

  listSessions({
    page = 1,
    status = 'ALL',
    cashRegisterId,
  } = {}) {
    return api(
      `/cash/sessions?${query({
        page,
        status,
        cashRegisterId,
      })}`
    );
  },

  openSession(data, csrf) {
    return api(
      '/cash/sessions',
      request('POST', data, csrf)
    );
  },

  getSession(id) {
    return api(
      `/cash/sessions/${id}`
    );
  },

  getSummary(id) {
    return api(
      `/cash/sessions/${id}/summary`
    );
  },

  // Movimentações

  listMovements(id, {
    page = 1,
    method,
    type,
  } = {}) {
    return api(
      `/cash/sessions/${id}/movements?${query({
        page,
        method,
        type,
      })}`
    );
  },

  createMovement(id, data, csrf) {
    return api(
      `/cash/sessions/${id}/movements`,
      request('POST', data, csrf)
    );
  },

  // Fechamento

  closeSession(id, data, csrf) {
    return api(
      `/cash/sessions/${id}/close`,
      request('POST', data, csrf)
    );
  },

  getClosing(id) {
    return api(
      `/cash/sessions/${id}/closing`
    );
  },
};

export default caixaService;