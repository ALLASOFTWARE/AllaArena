import { api } from './api.js';

const base = '/products';
const query = (params = {}) => new URLSearchParams(
  Object.entries(params).filter(([, value]) => value !== '' && value != null)
).toString();
function request(method, body, csrf) {
  return {
    method,
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify(body),
  };
}
export default {
  list: params => api(base + '?' + query(params)),
  get: id => api(base + '/' + encodeURIComponent(id)),
  create: (data, csrf) => api(base, request('POST', data, csrf)),
  update: (id, data, csrf) => api(base + '/' + encodeURIComponent(id), request('PATCH', data, csrf)),
  listCategories: params => api(base + '/categories?' + query(params)),
  createCategory: (data, csrf) => api(base + '/categories', request('POST', data, csrf)),
  updateCategory: (id, data, csrf) => api(base + '/categories/' + encodeURIComponent(id), request('PATCH', data, csrf)),
  listMovements: params => api(base + '/movements?' + query(params)),
  move: (id, data, csrf) => api(base + '/' + encodeURIComponent(id) + '/movements', request('POST', data, csrf)),
  getPolicy: () => api(base + '/policy'),
  setPolicy: (data, csrf) => api(base + '/policy', request('PATCH', data, csrf)),
};
