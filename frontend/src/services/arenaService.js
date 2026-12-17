
import { api } from './api.js';

const arenaService = {
  // Atualizar dados da arena

  update(data, csrf) {
    return api('/arena-admin/arena', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify(data),
    });
  },

  // Consultar registros de auditoria

  listAudit(page = 1, entity = '') {
    return api(
      `/arena-admin/audit?page=${page}&entity=${encodeURIComponent(entity)}`
    );
  },
};

export default arenaService;
