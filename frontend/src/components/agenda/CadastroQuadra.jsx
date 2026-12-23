import React from 'react';
import AgendaModal from './AgendaModal.jsx';
import service from '../../services/agendaService.js';
import { moneyToDecimal } from '../../utils/financeiro.js';

export default function CadastroQuadra({court, csrf, ...props}) {
  async function save(form) {
    const data = {
      name: form.get('name').trim(),
      modalities: [...new Set(
        form.get('modalities').split(',')
          .map(v => v.trim()).filter(Boolean)
      )],
      hourlyRate: moneyToDecimal(form.get('rate'), {
        allowZero: true,
      }),
    };

    if (!data.modalities.length) {
      throw new Error('Informe pelo menos uma modalidade.');
    }

    if (court) {
      return service.updateCourt(court.id, {
        ...data,
        active: form.get('active') === 'on',
        expectedUpdatedAt: court.updatedAt,
      }, csrf);
    }

    return service.createCourt(data, csrf);
  }

  return (
    <AgendaModal {...props}
      title={court ? 'Editar quadra' : 'Nova quadra'}
      action={save}>
      <label>Nome da quadra
        <input name="name" required maxLength={120}
          defaultValue={court?.name || ''}
          placeholder="Ex.: Quadra 01"/>
      </label>

      <label>Modalidades
        <input name="modalities" required
          defaultValue={court?.modalities?.join(', ') || ''}
          placeholder="Beach Tennis, Futevôlei"/>
        <small>Separe as modalidades por vírgula.</small>
      </label>

      <label>Valor por hora (R$)
        <input name="rate" required inputMode="decimal"
          defaultValue={court?.hourlyRate || ''}
          placeholder="60,00"/>
      </label>

      {court && <label className="agenda-check">
        <input type="checkbox" name="active"
          defaultChecked={court.active}/>
        Quadra ativa
      </label>}
    </AgendaModal>
  );
}
