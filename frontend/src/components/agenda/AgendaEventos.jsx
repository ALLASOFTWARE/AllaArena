import React from 'react';
import {Plus,CalendarClock} from 'lucide-react';
import {dateLabel,timeLabel,addDays} from '../../utils/agenda.js';
import {formatCurrency} from '../../utils/financeiro.js';

const chargeStatus={
  PAID:'Quitada',PARTIAL:'Pagamento parcial',
  PENDING:'Pendente',OVERDUE:'Vencida',CANCELED:'Cancelada',
};

function EventCard({event:e,court,controls,onAction}) {
  const group=e.kind==='ASSOCIATION';
  const canceled=e.status==='CANCELED';
  const billing=e.billing;

  const status=group
    ?(e.released?'Liberado':'Associação')
    :(canceled?'Cancelada':'Reservado');

  return <article className={
    'agenda-event '+(group?'association':'reservation')+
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
          (canceled?'red':e.released?'gray':group?'purple':'green')}>
          {status}
        </span>
      </div>

      <small>{court?.name||'Quadra'}</small>

      {!group&&<strong>{formatCurrency(e.amount)}</strong>}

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

      {!group&&!canceled&&controls.reserve&&<>
        {!billing&&!e.salesOrder&&<button className="secondary"
          onClick={()=>onAction('move',e)}>Reagendar</button>}

        {!e.salesOrder&&<button className="agenda-danger"
          onClick={()=>onAction('cancel',e)}>Cancelar</button>}

        {!billing&&controls.bill&&Number(e.amount)>0&&
          <button onClick={()=>onAction('bill',e)}>Cobrar</button>}
      </>}


      {!group&&!canceled&&e.salesOrder&&controls.salesRead&&
        <button onClick={()=>onAction('view-sale',e)}>
          Ver comanda
        </button>}

      {!group&&!canceled&&!e.salesOrder&&controls.salesOpen&&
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
          <p className="agenda-empty">Nenhuma reserva registrada.</p>}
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
