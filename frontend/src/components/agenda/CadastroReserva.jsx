import React, {useState} from 'react';
import AgendaModal from './AgendaModal.jsx';
import ClienteSearchSelect from '../ClienteSearchSelect.jsx';
import service from '../../services/agendaService.js';
import {timeLabel,timeMinute} from '../../utils/agenda.js';

export default function CadastroReserva({
  reservation:r, courts, date, courtId, start=1080, end=1140, csrf,
  canReadClients, ...props
}) {
  const [client,setClient] = useState(null);
  const [key] = useState(() => crypto.randomUUID());

  async function save(form) {
    const data = {
      courtId: form.get('courtId'),
      date: form.get('date'),
      startMinute: timeMinute(form.get('start')),
      endMinute: timeMinute(form.get('end'),true),
    };

    if(data.endMinute <= data.startMinute)
      throw new Error('O término deve ser posterior ao início.');

    if(r) return service.move(r.id,{
      ...data,expectedVersion:r.version,
    },csrf);

    const name = form.get('name').trim();

    if(!client && !name)
      throw new Error('Selecione um cliente ou informe um nome.');

    return service.reserve({
      ...data,
      clientId:client?.id || null,
      name:name || null,
      note:form.get('note').trim() || null,
      weeks:Number(form.get('weeks')),
      operationKey:key,
    },csrf);
  }

  return <AgendaModal {...props}
    title={r?'Reagendar reserva':'Nova reserva'}
    action={save}>
    <label>Quadra
      <select name="courtId" required
        defaultValue={r?.courtId||courtId||''}>
        <option value="">Selecione</option>
        {courts.map(c=><option key={c.id} value={c.id}>
          {c.name}
        </option>)}
      </select>
    </label>

    <label>Data
      <input type="date" name="date" required
        defaultValue={r?.date?.slice(0,10)||date}/>
    </label>

    <div className="agenda-grid">
      <label>Início
        <input name="start" required placeholder="18:00"
          defaultValue={timeLabel(r?.startMinute??start)}/>
      </label>
      <label>Término
        <input name="end" required placeholder="19:00"
          defaultValue={timeLabel(r?.endMinute??end)}/>
      </label>
    </div>
    {!r&&<>
      {canReadClients&&<ClienteSearchSelect value={client}
        onChange={setClient} label="Cliente (opcional)"/>}
      <label>Nome ou identificação
        <input name="name" placeholder="Ex.: Grupo do João"/>
      </label>
      <label>Observações (opcional)
        <textarea name="note" rows={2}/>
      </label>
      <label>Repetir semanalmente
        <input name="weeks" type="number" min="1" max="52"
          required defaultValue="1"/>
        <small>Quantidade de semanas, incluindo a primeira.</small>
      </label>
    </>}
  </AgendaModal>;
}
