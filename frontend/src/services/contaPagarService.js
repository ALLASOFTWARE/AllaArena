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

const base = '/payables';

const contaPagarService = {
  // Contas a pagar

  list(params = {}) {
    return api(`${base}?${query(params)}`);
  },

  summary(params = {}) {
    return api(`${base}/summary?${query(params)}`);
  },

  get(id) {
    return api(`${base}/${id}`);
  },

  create(data, csrf) {
    return api(
      base,
      request('POST', data, csrf)
    );
  },

  update(id, data, csrf) {
    return api(
      `${base}/${id}`,
      request('PATCH', data, csrf)
    );
  },

  cancel(id, data, csrf) {
    return api(
      `${base}/${id}/cancel`,
      request('POST', data, csrf)
    );
  },

  // Categorias

  listCategories(params = {}) {
    return api(
      `${base}/categories?${query(params)}`
    );
  },

  createCategory(data, csrf) {
    return api(
      `${base}/categories`,
      request('POST', data, csrf)
    );
  },

  updateCategory(id, data, csrf) {
    return api(
      `${base}/categories/${id}`,
      request('PATCH', data, csrf)
    );
  },

  // Pagamentos

  listPayments(params = {}) {
    return api(
      `${base}/payments?${query(params)}`
    );
  },

  getPayment(id) {
    return api(`${base}/payments/${id}`);
  },

  pay(data, csrf) {
    return api(
      `${base}/payments`,
      request('POST', data, csrf)
    );
  },

  // Estornos

  reversePayment(id, data, csrf) {
    return api(
      `${base}/payments/${id}/reverse`,
      request('POST', data, csrf)
    );
  },

    // Recorrências

  listRules(params = {}) {
    return api(`${base}/recurring?${query(params)}`);
  },

  createRule(data, csrf) {
    return api(
      `${base}/recurring`,
      request('POST', data, csrf)
    );
  },

  updateRule(id, data, csrf) {
    return api(
      `${base}/recurring/${id}`,
      request('PATCH', data, csrf)
    );
  },

  setRuleStatus(id, data, csrf) {
    return api(
      `${base}/recurring/${id}/status`,
      request('PATCH', data, csrf)
    );
  },

  listOccurrences(params = {}) {
    return api(`${base}/occurrences?${query(params)}`);
  },

  confirmOccurrence(id, data, csrf) {
    return api(
      `${base}/occurrences/${id}/confirm`,
      request('POST', data, csrf)
    );
  },
};

export default contaPagarService;