import React,{useEffect,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {Plus,RefreshCw,SlidersHorizontal,ChevronLeft,ChevronRight} from 'lucide-react';
import service from '../services/agendaService.js';
import {today,addDays,allActiveCourts} from '../utils/agenda.js';
import {hasPermission} from '../utils/permissoes.js';
import CadastroQuadra from '../components/agenda/CadastroQuadra.jsx';
import CadastroReserva from '../components/agenda/CadastroReserva.jsx';
import PagarReserva from '../components/agenda/PagarReserva.jsx';
import AgendaEventos from '../components/agenda/AgendaEventos.jsx';
import {QuadrasLista,GruposLista} from '../components/agenda/AgendaCadastros.jsx';
import {VincularGrupo,ConfirmarOperacao,AbrirComandaReserva} from '../components/agenda/AgendaOperacoes.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';
import './Agenda.css';

export default function Agenda({user,csrf}) {
  const navigate=useNavigate();
  const can=p=>hasPermission(user,p);
  const readAgenda=can('reservations.read');
  const manage=can('reservations.manage');
  const canGroups=readAgenda&&can('associations.read');

  const controls={
    reserve:readAgenda&&manage,
    lessons:readAgenda&&can('courts.read')&&can('lessons.read')&&can('lessons.manage'),
    groups:canGroups&&manage&&can('associations.manage'),
    courts:can('courts.manage'),
    charges:can('charges.read'),
    bill:manage&&can('charges.read')&&can('charges.create'),
    receive:can('payments.receive'),
    clients:can('clients.read'),
    salesRead:can('sales.read'),
    salesOpen:readAgenda&&can('sales.read')&&can('sales.open')&&can('courts.read'),
  };

  const [tab,setTab]=useState(readAgenda?'agenda':'courts');
  const [date,setDate]=useState(today);
  const [days,setDays]=useState(1);
  const [courtId,setCourtId]=useState('');
  const [status,setStatus]=useState('ACTIVE');
  const [filters,setFilters]=useState(false);
  const [showCanceled,setShowCanceled]=useState(false);
  const [page,setPage]=useState(1);
  const [revision,setRevision]=useState(0);
  const [data,setData]=useState(null);
  const [modal,setModal]=useState(null);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');

  const refresh=()=>setRevision(v=>v+1);

  function switchTab(value){
    setData(null);
    setTab(value);
    setPage(1);
    setFilters(false);
  }

  useEffect(()=>{
    let alive=true;
    setData(null);
    setError('');

    async function load(){
      try{
        let result;

        if(tab==='agenda'){
          result=await service.agenda({
            from:date,to:addDays(date,days-1),
          });
        }else if(tab==='courts'){
          result=await service.courts({status,page});
        }else{
          const [groups,courts]=await Promise.all([
            service.groups({status:'ALL',page}),
            allActiveCourts(service),
          ]);
          result={...groups,courts};
        }
        if(alive) setData(result);
      }catch(e){
        if(alive) setError(e.detail||'Não foi possível carregar os dados.');
      }
    }

    load();
    return ()=>{alive=false;};
  },[tab,date,days,status,page,revision]);

  function action(kind,event){
    if(kind==='view-sale'){
      navigate('/comandas?orderId='+encodeURIComponent(event.salesOrder.id));
      return;
    }
    if(kind==='receivables'){
      navigate('/contas-receber');
      return;
    }
    setModal({kind,event});
  }

  function success(){
    setModal(null);
    setNotice('Operação concluída com sucesso.');
    refresh();
  }

  const modalProps={
    csrf,onClose:()=>setModal(null),onSuccess:success,
  };

  const courts=data?.courts||[];
  const ready=Boolean(data);
  const activeCourts=courts.filter(c=>c.active!==false);

  return <div className="agenda-page">
    {notice&&<p role="status" className="agenda-success">{notice}</p>}
    {error&&<p role="alert" className="agenda-error">{error}</p>}

    <div className="agenda-tabs">
      {[
        ...(readAgenda?[['agenda','Agenda']]:[]),
        ['courts','Quadras'],
        ...(canGroups?[['groups','Grupos']]:[]),
      ].map(([value,label])=>
        <button key={value} aria-pressed={tab===value}
          className={tab===value?'active':'secondary'}
          onClick={()=>switchTab(value)}>{label}</button>)}
    </div>

    <div className="agenda-toolbar">
      <button className="secondary" onClick={refresh}>
        <RefreshCw size={16}/> Atualizar
      </button>

      {tab==='agenda'&&controls.reserve&&
        <button disabled={!ready||!activeCourts.length}
          onClick={()=>setModal({kind:'reserve',date})}>
          <Plus size={16}/> Nova reserva
        </button>}

      {tab==='courts'&&controls.courts&&
        <button onClick={()=>setModal({kind:'court'})}>
          <Plus size={16}/> Nova quadra
        </button>}
    </div>

    {tab==='agenda'&&<section className="agenda-filter">
      <div className="agenda-period">
        <div className="agenda-date-control">
          <button className="secondary" aria-label="Anterior"
            onClick={()=>setDate(addDays(date,-days))}>
            <ChevronLeft size={18}/>
          </button>
          <input type="date" aria-label="Data da agenda" value={date}
            onChange={e=>e.target.value&&setDate(e.target.value)}/>
          <button className="secondary" aria-label="Próximo"
            onClick={()=>setDate(addDays(date,days))}>
            <ChevronRight size={18}/>
          </button>
        </div>
        <div className="agenda-view-options">
          <button className="secondary" onClick={()=>setDate(today())}>
            Hoje
          </button>
          <button className={days===1?'':'secondary'}
            aria-pressed={days===1} onClick={()=>setDays(1)}>Dia</button>
          <button className={days===7?'':'secondary'}
            aria-pressed={days===7} onClick={()=>setDays(7)}>Semana</button>
          <button className="secondary" aria-expanded={filters}
            onClick={()=>setFilters(!filters)}>
            <SlidersHorizontal size={16}/> Filtros
          </button>
        </div>
      </div>

      {filters&&<div className="agenda-grid">
        <label>Quadra
          <select value={courtId} onChange={e=>setCourtId(e.target.value)}>
            <option value="">Todas as quadras</option>
            {courts.map(c=><option key={c.id} value={c.id}>
              {c.name}
            </option>)}
          </select>
        </label>
        <label className="agenda-check">
          <input type="checkbox" checked={showCanceled}
            onChange={e=>setShowCanceled(e.target.checked)}/>
          Exibir reservas canceladas
        </label>
      </div>}

      {(courtId||showCanceled)&&
        <button className="secondary" onClick={()=>{
          setCourtId('');setShowCanceled(false);
        }}>Limpar filtros</button>}
    </section>}

    {tab==='courts'&&<section className="agenda-filter">
      <button className="secondary" aria-expanded={filters}
        onClick={()=>setFilters(!filters)}>
        <SlidersHorizontal size={16}/> Filtros
      </button>
      {filters&&<label>Situação
        <select value={status} onChange={e=>{
          setStatus(e.target.value);setPage(1);
        }}>
          <option value="ACTIVE">Ativas</option>
          <option value="INACTIVE">Inativas</option>
          <option value="ALL">Todas</option>
        </select>
      </label>}
    </section>}

    {!ready&&!error&&<p role="status">Carregando...</p>}

    {ready&&tab==='agenda'&&<>
      {!courts.length?<div className="agenda-empty">
        Cadastre uma quadra para começar a organizar as reservas.
      </div>:<AgendaEventos date={date} days={days}
        courts={courts} events={data.events}
        courtId={courtId} showCanceled={showCanceled}
        controls={controls} onAction={action}
        onNew={day=>setModal({kind:'reserve',date:day})}/>}
    </>}

    {ready&&tab==='courts'&&<QuadrasLista courts={courts}
      canManage={controls.courts}
      onEdit={court=>setModal({kind:'court',court})}/>}

    {ready&&tab==='groups'&&<GruposLista
      groups={data.groups} courts={courts}
      canManage={controls.groups}
      onLink={group=>setModal({kind:'link',group})}/>}

    {ready&&tab!=='agenda'&&<PaginacaoLista
      page={page} hasMore={data.hasMore}
      onPageChange={setPage}/>}

    {modal?.kind==='court'&&<CadastroQuadra
      {...modalProps} court={modal.court}/>}

    {['reserve','move'].includes(modal?.kind)&&
      <CadastroReserva {...modalProps}
        date={modal.date||date}
        courtId={courtId} courts={activeCourts}
        reservation={modal.event}
        canReadClients={controls.clients}/>}


    {modal?.kind==='open-sale'&&<AbrirComandaReserva
      {...modalProps} event={modal.event}
      onClose={()=>{setModal(null);refresh();}}
      onSuccess={({order})=>{
        setModal(null);
        navigate('/comandas?orderId='+encodeURIComponent(order.id));
      }}/>}

    {modal?.kind==='bill'&&<PagarReserva {...modalProps}
      reservation={modal.event}
      canReceive={controls.receive}
      canReadClients={controls.clients}/>}

    {modal?.kind==='link'&&<VincularGrupo
      {...modalProps} group={modal.group}
      courts={activeCourts}/>}

    {['release','cancel','lesson-release'].includes(modal?.kind)&&
      <ConfirmarOperacao {...modalProps}
        kind={modal.kind} event={modal.event}/>}

  </div>;
}
