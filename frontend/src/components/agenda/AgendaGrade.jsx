import React,{useEffect,useRef} from 'react';
import {
  addDays,dateLabel,timeLabel,today,nowMinute,
  gridRange,freeSlots,placeEvents,
} from '../../utils/agenda.js';
import {eventStatus,chargeStatus} from './AgendaEventos.jsx';

const dayTitle=day=>new Date(day+'T00:00:00Z').toLocaleDateString('pt-BR',{
  weekday:'short',day:'2-digit',month:'2-digit',timeZone:'UTC',
});

const at=(minute,range)=>
  `calc(var(--agenda-hour) * ${(minute-range.start)/60})`;

function EventBlock({item:{event:e,left,width},range,courtName,onOpen}) {
  const status=eventStatus(e);
  const time=timeLabel(e.startMinute)+' – '+timeLabel(e.endMinute);
  const detail=e.salesOrder
    ?'Comanda #'+e.salesOrder.number
    :e.billing?(chargeStatus[e.billing.financialStatus]||status.label)
      :status.label;

  return <button type="button"
    className={'agenda-block '+status.type+(status.inactive?' inactive':'')+
      (e.endMinute-e.startMinute<=30?' short':'')}
    style={{
      top:at(e.startMinute,range),
      height:`calc(var(--agenda-hour) * ${(e.endMinute-e.startMinute)/60} - 2px)`,
      left:left+'%',width:`calc(${width}% - 3px)`,
    }}
    title={time+' · '+e.name+' · '+detail}
    aria-label={[time,e.name,courtName,status.label,
      detail!==status.label?detail:''].filter(Boolean).join(', ')}
    onClick={()=>onOpen(e)}>
    <strong>{e.name}</strong>
    <span>{time}</span>
    <span>{detail}</span>
  </button>;
}

export default function AgendaGrade({
  date,days,events,courts,courtId,showCanceled,
  canReserve,scroll,onOpen,onNew,
}) {
  const box=useRef(null);
  const now=today();
  const minute=nowMinute();

  const visible=events.filter(e=>showCanceled||e.status!=='CANCELED');

  // No dia, uma coluna por quadra; na semana, uma coluna por dia da quadra.
  const shown=courtId?courts.filter(c=>c.id===courtId):courts;
  const columns=days===1
    ?shown.map(court=>({key:court.id,title:court.name,day:date,court}))
    :Array.from({length:days},(_,i)=>{
      const day=addDays(date,i);
      return {key:day,title:dayTitle(day),day,court:shown[0]};
    });

  const lists=columns.map(({day,court})=>visible.filter(e=>
    e.courtId===court?.id&&e.date.slice(0,10)===day));
  const range=gridRange(lists.flat());
  const hours=[];
  for(let h=range.start;h<range.end;h+=60) hours.push(h);

  // Abre perto da hora atual ou do primeiro horário ocupado e, depois de
  // salvar ou trocar o dia, mantém a posição em que a pessoa estava.
  useEffect(()=>{
    const node=box.current;
    if(scroll.current!=null){
      node.scrollTop=scroll.current;
      return;
    }
    const hour=parseFloat(getComputedStyle(node.querySelector('.agenda-hours'))
      .height)/((range.end-range.start)/60);
    const starts=lists.flat().map(e=>e.startMinute);
    const target=columns.some(c=>c.day===now)
      ?minute:starts.length?Math.min(...starts):range.start;
    node.scrollTop=Math.max(0,((target-range.start)/60-1)*hour);
  },[]);

  return <div className="agenda-board" ref={box} role="region" tabIndex={0}
    aria-label={'Grade de horários, '+(days===1?dateLabel(date)
      :(shown[0]?.name||'')+', semana de '+dateLabel(date))}
    onScroll={e=>{scroll.current=e.currentTarget.scrollTop;}}
    style={{'--agenda-columns':columns.length,
      '--agenda-hours':(range.end-range.start)/60}}>

    <div className="agenda-board-head">
      <span className="agenda-corner"/>
      {columns.map(c=><strong key={c.key}
        className={days>1&&c.day===now?'today':''}>{c.title}</strong>)}
    </div>

    <div className="agenda-board-body">
      <div className="agenda-hours" aria-hidden="true">
        {hours.map(h=><span key={h} style={{top:at(h,range)}}>
          {timeLabel(h)}</span>)}
      </div>

      {columns.map((c,index)=><div className="agenda-column" key={c.key}
        role="group" aria-label={c.title}>

        {canReserve&&c.day>=now&&freeSlots(lists[index],range).map(slot=>
          <button type="button" key={slot.start} tabIndex={-1}
            className={'agenda-slot'+
              (c.day===now&&slot.start+30<=minute?' past':'')}
            style={{top:at(slot.start,range)}}
            aria-label={'Reservar '+c.title+' às '+timeLabel(slot.start)}
            onClick={()=>onNew({date:c.day,courtId:c.court.id,...slot})}>
            <span aria-hidden="true">+ {timeLabel(slot.start)}</span>
          </button>)}

        {placeEvents(lists[index])
          .sort((a,b)=>a.event.startMinute-b.event.startMinute)
          .map(item=><EventBlock
            key={item.event.kind+':'+item.event.id+':'+item.event.startMinute}
            item={item} range={range} courtName={c.court.name}
            onOpen={onOpen}/>)}

        {c.day===now&&minute>=range.start&&
          <i className="agenda-now" style={{top:at(minute,range)}}/>}
      </div>)}
    </div>
  </div>;
}
