
import { api } from './api.js';

const arenaService = {
  // Consultar dados da arena

  get() {
    return api('/arena-admin/arena');
  },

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

  listAudit(page = 1, entity = '', action = '') {
    return api(
      `/arena-admin/audit?page=${page}&entity=${encodeURIComponent(entity)}&action=${encodeURIComponent(action)}`
    );
  },
};

export default arenaService;
