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

const cobrancaService = {
  // Consultar contas a receber

  list({
    page = 1,
    search = '',
    clientId,
    category,
    status = 'ALL',
    from,
    to,
  } = {}) {
    return api(
      `/charges?${query({
        page,
        search,
        clientId,
        category,
        status,
        from,
        to,
      })}`
    );
  },

  // Resumo financeiro geral ou individual

  summary({
    search = '',
    clientId,
    category,
    from,
    to,
  } = {}) {
    return api(
      `/charges/summary?${query({
        search,
        clientId,
        category,
        from,
        to,
      })}`
    );
  },

  // Consultar cobrança individual

  get(id) {
    return api(`/charges/${id}`);
  },

  // Criar cobrança avulsa

  create(data, csrf) {
    return api(
      '/charges',
      request('POST', data, csrf)
    );
  },

  // Cancelar cobrança

  cancel(id, data, csrf) {
    return api(
      `/charges/${id}/cancel`,
      request('POST', data, csrf)
    );
  },
};

export default cobrancaService;