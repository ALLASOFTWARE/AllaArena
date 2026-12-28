import { api } from './api.js';

// kind: financial, sales, courts ou people.
// params: from, to e, somente em courts, courtId.
function query(params) {
  return new URLSearchParams(
    Object.entries(params).filter(([, value]) => value)
  ).toString();
}

const relatorioService = {
  get(kind, params) {
    return api(`/dashboard/reports/${kind}?${query(params)}`);
  },
};

export default relatorioService;
