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

const pagamentoService = {
  // Histórico de recebimentos

  list({
    page = 1,
    search = '',
    clientId,
    chargeId,
    method,
    from,
    to,
  } = {}) {
    return api(
      `/payments?${query({
        page,
        search,
        clientId,
        chargeId,
        method,
        from,
        to,
      })}`
    );
  },

  // Prévia de recebimento automático

  preview(data, csrf) {
    return api(
      '/payments/preview',

      request('POST', data, csrf)
    );
  },

  // Confirmar recebimento

  receive(data, csrf) {
    return api(
      '/payments',

      request('POST', data, csrf)
    );
  },

  // Registrar estorno no caixa atual
  reverse(id, data, csrf) {
    return api(
      `/payments/${id}/reversals`,
      request('POST', data, csrf)
    );
  },

  // Consultar recebimento individual

  get(id) {
    return api(`/payments/${id}`);
  },
};

export default pagamentoService;