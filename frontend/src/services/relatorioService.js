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

  // Devolve o CSV pronto do servidor, com os mesmos filtros da tela.
  exportCsv(kind, params, section) {
    return api(
      `/dashboard/reports/${kind}/export?${query({ ...params, section })}`,
      { responseType: 'blob' }
    );
  },
};

export default relatorioService;
