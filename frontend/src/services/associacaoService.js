import { api } from './api.js';

function query(params = {}) {
  return new URLSearchParams(
    Object.entries(params).filter(
      ([, value]) => value != null && value !== ''
    )
  ).toString();
}

const read = (path, params) =>
  api(`/associations${path}?${query(params)}`);

const write = (path, method, data, csrf) =>
  api(`/associations${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrf,
    },
    body: JSON.stringify(data),
  });

const id = encodeURIComponent;

export default {
  plans: params => read('/plans', params),
  groups: params => read('/groups', params),
  members: params => read('/members', params),
  clients: params => read('/clients', params),

  createPlan: (data, csrf) =>
    write('/plans', 'POST', data, csrf),
  updatePlan: (key, data, csrf) =>
    write(`/plans/${id(key)}`, 'PATCH', data, csrf),

  createGroup: (data, csrf) =>
    write('/groups', 'POST', data, csrf),
  updateGroup: (key, data, csrf) =>
    write(`/groups/${id(key)}`, 'PATCH', data, csrf),

  createMember: (data, csrf) =>
    write('/members', 'POST', data, csrf),
  updateMember: (key, data, csrf) =>
    write(`/members/${id(key)}`, 'PATCH', data, csrf),

  endMember: (key, data, csrf) =>
    write(`/members/${id(key)}/end`, 'POST', data, csrf),

  memberCharges: (key, params) =>
    read(`/members/${id(key)}/charges`, params),

  cancelCharge: (member, charge, data, csrf) =>
    write(
      `/members/${id(member)}/charges/${id(charge)}/cancel`,
      'POST', data, csrf
    ),
};
