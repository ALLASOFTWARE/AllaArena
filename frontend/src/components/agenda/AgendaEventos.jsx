import React from 'react';
import {Plus,CalendarClock} from 'lucide-react';
import {dateLabel,timeLabel,addDays} from '../../utils/agenda.js';
import {formatCurrency} from '../../utils/financeiro.js';

export const chargeStatus={
  PAID:'Quitada',PARTIAL:'Pagamento parcial',
  PENDING:'Pendente',OVERDUE:'Vencida',CANCELED:'Cancelada',
};

export function eventStatus(e) {
  if(e.kind==='LESSON') return {type:'lesson',inactive:e.released,
    label:e.released?'Aula cancelada':'Aula'};
  if(e.kind==='ASSOCIATION') return {type:'association',inactive:e.released,
    label:e.released?'Liberado':'Associação'};
  const canceled=e.status==='CANCELED';
  return {type:'reservation',inactive:canceled,
    label:canceled?'Cancelada':'Reservado'};
}

export function EventCard({event:e,court,controls,onAction}) {
  const group=e.kind==='ASSOCIATION';
  const lesson=e.kind==='LESSON';
  const reservation=e.kind==='RESERVATION';
  const canceled=e.status==='CANCELED';
  const billing=e.billing;

  const status=eventStatus(e).label;

  return <article className={
    'agenda-event '+(lesson?'lesson':group?'association':'reservation')+
    ((canceled||e.released)?' inactive':'')
  }>
    <div className="agenda-event-time">
      <CalendarClock size={17}/>
      {timeLabel(e.startMinute)} – {timeLabel(e.endMinute)}
    </div>

    <div className="agenda-event-info">
      <div className="agenda-card-head">
        <strong>{e.name}</strong>
        <span className={'agenda-badge '+
          (canceled?'red':e.released?'gray':lesson?'teal':group?'purple':'green')}>
          {status}
        </span>
      </div>

      <small>{court?.name||'Quadra'}</small>

      {reservation&&<strong>{formatCurrency(e.amount)}</strong>}

      {billing&&<p>
        Cobrança: {chargeStatus[billing.financialStatus]||
          billing.financialStatus}
        <br/>Saldo: {formatCurrency(billing.outstandingAmount)}
      </p>}
    </div>

    <div className="agenda-event-actions">
      {group&&controls.groups&&
        <button className="secondary" onClick={()=>onAction('release',e)}>
          {e.released?'Restaurar horário':'Liberar horário'}
        </button>}

      {lesson&&controls.lessons&&
        <button className="secondary"
          onClick={()=>onAction('lesson-release',e)}>
          {e.released?'Restaurar aula':'Cancelar aula'}
        </button>}

      {reservation&&!canceled&&controls.reserve&&<>
        {!billing&&!e.salesOrder&&<button className="secondary"
          onClick={()=>onAction('move',e)}>Reagendar</button>}

        {!e.salesOrder&&<button className="agenda-danger"
          onClick={()=>onAction('cancel',e)}>Cancelar</button>}

        {!billing&&controls.bill&&Number(e.amount)>0&&
          <button onClick={()=>onAction('bill',e)}>Cobrar</button>}
      </>}


      {reservation&&!canceled&&e.salesOrder&&controls.salesRead&&
        <button onClick={()=>onAction('view-sale',e)}>
          Ver comanda
        </button>}

      {reservation&&!canceled&&!e.salesOrder&&controls.salesOpen&&
        <button onClick={()=>onAction('open-sale',e)}>
          <Plus size={16}/> Abrir comanda
        </button>}

      {billing&&controls.charges&&
        <button className="secondary"
          onClick={()=>onAction('receivables',e)}>
          Ver financeiro
        </button>}
    </div>
  </article>;
}

export default function AgendaEventos({
  date,days,events,courts,courtId,showCanceled,
  controls,onAction,onNew,
}) {
  return <div className="agenda-days">
    {Array.from({length:days},(_,i)=>{
      const day=addDays(date,i);

      const rows=events.filter(e=>
        e.date.slice(0,10)===day&&
        (!courtId||e.courtId===courtId)&&
        (showCanceled||e.status!=='CANCELED')
      ).sort((a,b)=>
        a.startMinute-b.startMinute||a.endMinute-b.endMinute
      );

      return <section className="agenda-day" key={day}>
        <header className="agenda-card-head">
          <h3>{dateLabel(day)}</h3>
          {controls.reserve&&courts.length>0&&
            <button className="secondary"
              onClick={()=>onNew(day)}>
              <Plus size={16}/> Reserva
            </button>}
        </header>
        {!rows.length&&
          <p className="agenda-empty">Nenhum agendamento registrado.</p>}
        {rows.map(e=><EventCard
          key={e.kind+':'+e.id+':'+e.date+':'+e.startMinute}
          event={e}
          court={courts.find(c=>c.id===e.courtId)}
          controls={controls}
          onAction={onAction}/>)}
      </section>;
    })}
  </div>;
}
