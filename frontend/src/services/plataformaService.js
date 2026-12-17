
import { api } from './api.js';

function request(method, body, csrf) {
  return {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
    },
    ...(body !== undefined
      ? { body: JSON.stringify(body) }
      : {}),
  };
}

const plataformaService = {
  // Autenticação

  me() {
    return api('/platform/auth/me');
  },

  csrf() {
    return api('/platform/auth/csrf');
  },

  login(data) {
    return api(
      '/platform/auth/login',
      request('POST', data)
    );
  },

  logout(csrf) {
    return api(
      '/platform/auth/logout',
      request('POST', undefined, csrf)
    );
  },

  forgotPassword(data) {
    return api(
      '/platform/auth/password/forgot',
      request('POST', data)
    );
  },

  changePassword(data, csrf) {
    return api(
      '/platform/auth/password/change',
      request('POST', data, csrf)
    );
  },

  // Arenas

  listArenas(page = 1, search = '') {
    return api(
      `/platform/arenas?page=${page}&search=${encodeURIComponent(search)}`
    );
  },

  createArena(data, csrf) {
    return api(
      '/platform/arenas',
      request('POST', data, csrf)
    );
  },

  updateArena(id, data, csrf) {
    return api(
      `/platform/arenas/${id}`,
      request('PATCH', data, csrf)
    );
  },

  // Planos

  listPlans(page = 1, search = '') {
    return api(
      `/platform/plans?page=${page}&search=${encodeURIComponent(search)}`
    );
  },

  createPlan(data, csrf) {
    return api(
      '/platform/plans',
      request('POST', data, csrf)
    );
  },

  updatePlan(id, data, csrf) {
    return api(
      `/platform/plans/${id}`,
      request('PATCH', data, csrf)
    );
  },

  createPlanVersion(id, data, csrf) {
    return api(
      `/platform/plans/${id}/versions`,
      request('POST', data, csrf)
    );
  },

  // Assinaturas

  listSubscriptions(arenaId) {
    return api(
      `/platform/arenas/${arenaId}/subscriptions`
    );
  },

  createSubscription(arenaId, data, csrf) {
    return api(
      `/platform/arenas/${arenaId}/subscriptions`,
      request('POST', data, csrf)
    );
  },

  replaceSubscription(arenaId, id, data, csrf) {
    return api(
      `/platform/arenas/${arenaId}/subscriptions/${id}/replace`,
      request('POST', data, csrf)
    );
  },

  updateSubscription(arenaId, id, data, csrf) {
    return api(
      `/platform/arenas/${arenaId}/subscriptions/${id}`,
      request('PATCH', data, csrf)
    );
  },

  // Auditoria

  listAudit(page = 1, entity = '') {
    return api(
      `/platform/audit?page=${page}&entity=${encodeURIComponent(entity)}`
    );
  },
};

export default plataformaService;
