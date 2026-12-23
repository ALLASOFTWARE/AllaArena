import React from 'react';
import {Pencil,Link2} from 'lucide-react';
import {formatCurrency} from '../../utils/financeiro.js';
import {timeLabel} from '../../utils/agenda.js';

const weekdays=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];

export function QuadrasLista({courts,canManage,onEdit}) {
  if(!courts.length) return <p>Nenhuma quadra encontrada.</p>;

  return <div className="agenda-cards">
    {courts.map(c=><article key={c.id} className="agenda-card">
      <div className="agenda-card-head">
        <strong>{c.name}</strong>
        <span className={'agenda-badge '+(c.active?'green':'gray')}>
          {c.active?'Ativa':'Inativa'}
        </span>
      </div>
      <p>{c.modalities.join(' · ')}</p>
      <strong className="agenda-price">
        {formatCurrency(c.hourlyRate)}
        <small> / hora</small>
      </strong>
      {canManage&&<div className="agenda-actions">
        <button className="secondary" onClick={()=>onEdit(c)}>
          <Pencil size={16}/> Editar
        </button>
      </div>}
    </article>)}
  </div>;
}

export function GruposLista({groups,courts,canManage,onLink}) {
  if(!groups.length) return <p>Nenhum grupo encontrado.</p>;

  return <div className="agenda-cards">
    {groups.map(g=><article key={g.id} className="agenda-card">
      <div className="agenda-card-head">
        <strong>{g.name}</strong>
        <span className={'agenda-badge '+(g.active?'green':'gray')}>
          {g.active?'Ativo':'Inativo'}
        </span>
      </div>
      <p>{courts.find(c=>c.id===g.courtId)?.name||
        (g.courtId?'Quadra vinculada':'Sem quadra vinculada')}</p>
      <div className="agenda-schedules">
        {(g.schedules||[]).map((s,i)=><span key={s.id||i}>
          {weekdays[s.weekDay]} · {timeLabel(s.startMinute)}
          {' – '}{timeLabel(s.endMinute)}
        </span>)}
      </div>
      {canManage&&(g.active||g.courtId)&&
        <div className="agenda-actions">
          <button className="secondary" onClick={()=>onLink(g)}>
            <Link2 size={16}/> Alterar vínculo
          </button>
        </div>}
    </article>)}
  </div>;
}
