import React from 'react';
import AgendaModal from './AgendaModal.jsx';
import service from '../../services/agendaService.js';
import lessons from '../../services/aulaService.js';

export function VincularGrupo({group,courts,csrf,...props}) {
  return <AgendaModal {...props} title="Vincular quadra"
    action={form=>service.linkGroup(group.id,{
      courtId:form.get('courtId')||null,
      expectedUpdatedAt:group.updatedAt,
    },csrf)}>

    <p><strong>{group.name}</strong></p>

    <label>Quadra
      <select name="courtId" defaultValue={group.courtId||''}>
        <option value="">Sem quadra</option>
        {courts.map(c=><option key={c.id} value={c.id}>
          {c.name}
        </option>)}
      </select>
    </label>
    <small>Os horários fixos aparecerão automaticamente na agenda.</small>
  </AgendaModal>;
}

export function ConfirmarOperacao({kind,event:e,csrf,...props}) {
  const cancel=kind==='cancel';
  const lesson=kind==='lesson-release';

  const title=lesson
    ?(e.released?'Restaurar aula':'Cancelar aula')
    :cancel?'Cancelar reserva':
      e.released?'Restaurar horário':'Liberar horário';

  async function save() {
    if(cancel){
      return service.cancel(e.id,{
        expectedVersion:e.version,
      },csrf);
    }

    if(lesson){
      return lessons.releaseOccurrence(
        e.lessonClassId,
        e.scheduleId,
        {
          date:e.date.slice(0,10),
          released:!e.released,
        },
        csrf
      );
    }

    return service.release(e.groupId,{
      date:e.date.slice(0,10),
      startMinute:e.startMinute,
      endMinute:e.endMinute,
      released:!e.released,
    },csrf);
  }

  return <AgendaModal {...props}
    title={title} action={save} label="Confirmar">
    <strong>{e.name}</strong>
    <p>{lesson?
      e.released?
        'Confirma a restauração desta aula? A quadra precisa estar livre.':
        'A quadra ficará disponível somente nesta data. A turma e as mensalidades serão preservadas.':
      cancel?
      'Confirma o cancelamento desta reserva?':
      e.released?
      'Confirma a restauração do horário do grupo?':
      'O horário ficará disponível para outras reservas somente nesta data.'}
    </p>
    {cancel&&e.billing&&<p>
      Se houver pagamentos, será necessário realizar o estorno
      antes do cancelamento.
    </p>}
  </AgendaModal>;
}


import sales from '../../services/comandaService.js';

export function AbrirComandaReserva({event:e,csrf,...props}) {
  const [operationKey] = React.useState(()=>crypto.randomUUID());

  return <AgendaModal {...props}
    title="Abrir comanda da reserva"
    label="Abrir comanda"
    action={()=>sales.open({
      kind:'TAB',
      reservationId:e.id,
      expectedReservationVersion:e.version,
      operationKey,
    },csrf)}>
    <strong>{e.name}</strong>
    <p>A comanda será vinculada à reserva e utilizará a identificação já cadastrada.</p>
    <small>Nenhum pagamento será registrado agora.</small>
  </AgendaModal>;
}
