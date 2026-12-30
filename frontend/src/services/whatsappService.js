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

const preferencePath = clientId => `/whatsapp/clients/${encodeURIComponent(clientId)}/preference`;

// Contrato em docs/api-whatsapp.md. A rota de webhook é só entre servidores.
const whatsappService = {
  settings() {
    return api('/whatsapp/settings');
  },

  saveConnection(data, csrf) {
    return api('/whatsapp/settings', request('PATCH', data, csrf));
  },

  checkConnection(expectedVersion, csrf) {
    return api('/whatsapp/settings/check', request('POST', { expectedVersion }, csrf));
  },

  saveActivation(data, csrf) {
    return api('/whatsapp/settings/activation', request('PATCH', data, csrf));
  },

  saveMonthlyPolicy(data, csrf) {
    return api('/whatsapp/settings/monthly-reminders', request('PATCH', data, csrf));
  },

  saveNotificationPolicy(data, csrf) {
    return api('/whatsapp/settings/notifications', request('PATCH', data, csrf));
  },

  templates() {
    return api('/whatsapp/templates');
  },

  saveTemplate(kind, data, csrf) {
    return api(`/whatsapp/templates/${encodeURIComponent(kind)}`, request('PATCH', data, csrf));
  },

  messages(params) {
    const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value));
    return api(`/whatsapp/messages?${query}`);
  },

  retryMessage(id, data, csrf) {
    return api(`/whatsapp/messages/${encodeURIComponent(id)}/retry`, request('POST', data, csrf));
  },

  preference(clientId) {
    return api(preferencePath(clientId));
  },

  savePreference(clientId, data, csrf) {
    return api(preferencePath(clientId), request('PATCH', data, csrf));
  },
};

export default whatsappService;
