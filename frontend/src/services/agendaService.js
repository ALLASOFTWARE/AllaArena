import { api } from './api.js';

const query = params => new URLSearchParams(
  Object.entries(params || {}).filter(([,v]) => v !== '' && v != null)
).toString();

const request = (path, method, body, csrf) =>
  api(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrf,
    },
    body: JSON.stringify(body),
  });

export default {
  courts: params => api('/courts?' + query(params)),
  createCourt: (data, csrf) =>
    request('/courts', 'POST', data, csrf),
  updateCourt: (id, data, csrf) =>
    request('/courts/' + id, 'PATCH', data, csrf),

  agenda: params => api('/agenda?' + query(params)),

  reserve: (data, csrf) =>
    request('/agenda/reservations', 'POST', data, csrf),
  move: (id, data, csrf) =>
    request('/agenda/reservations/' + id + '/move', 'POST', data, csrf),
  cancel: (id, data, csrf) =>
    request('/agenda/reservations/' + id + '/cancel', 'POST', data, csrf),
  bill: (id, data, csrf) =>
    request('/agenda/reservations/' + id + '/bill', 'POST', data, csrf),

  groups: params => api('/associations/groups?' + query(params)),
  linkGroup: (id, data, csrf) =>
    request('/agenda/groups/' + id + '/court', 'PATCH', data, csrf),
  release: (id, data, csrf) =>
    request('/agenda/groups/' + id + '/release', 'POST', data, csrf),
};
