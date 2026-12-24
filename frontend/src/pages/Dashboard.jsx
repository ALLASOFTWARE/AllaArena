import React, { useEffect, useState } from 'react';

import {
  Wallet, TrendingUp, TrendingDown, ShoppingBag,
  Users, Package, AlertTriangle, CalendarDays,
  RefreshCw, SlidersHorizontal, ArrowRight, ChevronRight,
  HandCoins, Receipt, CreditCard, CircleCheck, LayoutGrid,
} from 'lucide-react';

import { api } from '../services/api.js';
import agendaService from '../services/agendaService.js';
import salesService from '../services/comandaService.js';
import {
  formatCurrency, todayCivil,
} from '../utils/financeiro.js';
import { dateLabel, nowMinute, today } from '../utils/agenda.js';
import { hasPermission } from '../utils/permissoes.js';
import {
  attentionItems, tableOccupancy, upcomingEvents,
} from '../utils/painel.js';

import './Dashboard.css';

function Metric({ label, value, icon: Icon, tone, detail, onClick }) {
  return (
    <article className={`dash-metric ${tone || ''}`}>
      <div className="dash-metric-top">
        {onClick
          ? <button type="button" className="dash-metric-open"
              onClick={onClick}>{label} <ArrowRight size={14}/></button>
          : <span>{label}</span>}
        <div className="dash-icon"><Icon size={20}/></div>
      </div>

      <strong>{value}</strong>

      {detail && <small>{detail}</small>}
    </article>
  );
}

const attentionIcons = {
  cash: Wallet,
  receivables: HandCoins,
  payables: Receipt,
  stock: Package,
};

const UPCOMING_LIMIT = 5;

async function allTables() {
  const tables = [];

  for (let page = 1; ; page++) {
    const result = await salesService.tables({ page });
    tables.push(...result.tables);
    if (!result.hasMore) return tables;
  }
}

function datesFor(mode) {
  const today = todayCivil();

  if (mode === 'TODAY') {
    return { from: today, to: today };
  }

  if (mode === 'WEEK') {
    const start = new Date(today + 'T00:00:00Z');

    start.setUTCDate(start.getUTCDate() - 6);

    return {
      from: start.toISOString().slice(0, 10),
      to: today,
    };
  }

  return {
    from: today.slice(0, 7) + '-01',
    to: today,
  };
}

export default function Dashboard({
  user,
  menuItems = [],
  onNavigate,
}) {
  const [mode, setMode] = useState('TODAY');
  const [period, setPeriod] = useState(() => datesFor('TODAY'));
  const [draft, setDraft] = useState(period);

  const [showFilters, setShowFilters] = useState(false);
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState(null);

  const key = JSON.stringify([
    user.id,
    user.arenaId,
    period.from,
    period.to,
    revision,
  ]);

  const current = response?.key === key ? response : null;
  const periodData = current?.data;

  // Pendências e operação não dependem do período: continuam na tela enquanto
  // o novo período carrega. Os resultados, não, para não exibir valor trocado.
  const [latest, setLatest] = useState(null);
  const data = periodData ?? latest;

  const canAgenda = ['reservations.read', 'courts.read']
    .every(permission => hasPermission(user, permission));
  const canTables = hasPermission(user, 'sales.read');
  const canReceive = hasPermission(user, 'payments.receive') ||
    hasPermission(user, 'sales.close');

  const [agenda, setAgenda] = useState(null);
  const [tables, setTables] = useState(null);

  useEffect(() => {
    let disposed = false;
    const day = today();

    setAgenda(null);
    setTables(null);

    if (canAgenda) {
      agendaService.agenda({ from: day, to: day })
        .then(result => { if (!disposed) setAgenda(result); })
        .catch(() => { if (!disposed) setAgenda({ failed: true }); });
    }

    // Sem resposta, o cartão de mesas apenas não aparece.
    if (canTables) {
      allTables()
        .then(result => { if (!disposed) setTables(tableOccupancy(result)); })
        .catch(() => {});
    }

    return () => { disposed = true; };
  }, [user.id, user.arenaId, canAgenda, canTables, revision]);

  useEffect(() => {
    let disposed = false;

    const params = new URLSearchParams(period);

    api(`/dashboard/summary?${params}`)
      .then(result => {
        if (!disposed) {
          setResponse({
            key, data: result.dashboard
          });
          setLatest(result.dashboard);
        }
      })
      .catch(error => {
        if (!disposed) {
          setResponse({
            key,
            error: error.detail ||
              'Não foi possível carregar os indicadores.',
          });
        }
      });

    return () => { disposed = true; };

  }, [key]);

  function selectPeriod(value) {
    setMode(value);

    if (value === 'CUSTOM') {
      setDraft(period);
      setShowFilters(true);
      return;
    }

    const next = datesFor(value);

    setPeriod(next);
    setDraft(next);
    setShowFilters(false);
  }

  function go(id) {
    return menuItems.some(item => item.id === id)
      ? () => onNavigate(id)
      : undefined;
  }

  const refresh = () => setRevision(v => v + 1);

  const attention = data
    ? attentionItems(data, { canReceive: canReceive && Boolean(go('cash')) })
    : [];
  const checksAttention = data &&
    (data.receivables || data.payables || data.stock || data.cash);
  const upcoming = agenda?.events
    ? upcomingEvents(agenda.events, agenda.courts, nowMinute())
    : [];

  const shortcuts = [
    ['sales', ShoppingBag],
    ['agenda', CalendarDays],
    ['clients', Users],
    ['associations', Users],
    ['cash', Wallet],
    ['receivables', HandCoins],
    ['payables', Receipt],
    ['products', Package],
  ];

  return (
    <section className="dashboard-page">

      <header className="dash-welcome">
        <div>
          <h2>Olá, {user.name}!</h2>
          <p className="dash-today">{dateLabel(today())}</p>
        </div>

        <button type="button" className="dash-secondary dash-refresh"
          aria-label="Atualizar" title="Atualizar" onClick={refresh}>
          <RefreshCw size={18}/>
        </button>
      </header>

      {!current && !data && (
        <div className="dash-notice" role="status">
          Carregando indicadores...
        </div>
      )}

      {current?.error && !data && (
        <div className="dash-error" role="alert">
          {current.error}
          <button type="button" className="dash-secondary" onClick={refresh}>
            Tentar novamente
          </button>
        </div>
      )}

      {data && <>
        {(checksAttention || canAgenda) && <div className="dash-today-grid">

          {checksAttention && <article className="dash-panel">
            <h3><AlertTriangle size={19}/> Precisa de atenção</h3>

            {!attention.length && <p className="dash-clear">
              <CircleCheck size={20}/> Nenhuma pendência agora.
            </p>}

            {attention.length > 0 && <ul className="dash-list">
              {attention.map(item => {
                const Icon = attentionIcons[item.id];
                const open = go(item.page);
                const content = <>
                  <span className={'dash-list-icon ' + item.id}>
                    <Icon size={19}/>
                  </span>
                  <span className="dash-list-text">
                    <strong>{item.title}</strong>
                    <small>{item.detail}</small>
                  </span>
                  {item.amount && <strong className="dash-red">
                    {formatCurrency(item.amount)}
                  </strong>}
                </>;

                return <li key={item.id}>
                  {open
                    ? <button type="button" className="dash-list-row"
                        onClick={open}>
                        {content}<ChevronRight size={17}/>
                      </button>
                    : <div className="dash-list-row">{content}</div>}
                </li>;
              })}
            </ul>}
          </article>}

          {canAgenda && <article className="dash-panel">
            <h3><CalendarDays size={19}/> Próximos horários de hoje</h3>

            {!agenda && <p role="status">Carregando horários...</p>}
            {agenda?.failed && <p role="alert">
              Não foi possível carregar os horários.
            </p>}
            {agenda?.events && !upcoming.length &&
              <p>Nenhum horário ocupado até o fim do dia.</p>}

            {upcoming.length > 0 && <ul className="dash-list">
              {upcoming.slice(0, UPCOMING_LIMIT).map(event =>
                <li className="dash-list-row" key={event.key}>
                  <span className="dash-time">{event.time}</span>
                  <span className="dash-list-text">
                    <strong>{event.name}</strong>
                    <small>{event.court}</small>
                  </span>
                  {event.now && <span className="dash-now">Agora</span>}
                </li>)}
            </ul>}

            {go('agenda') && <button type="button" className="dash-link"
              onClick={go('agenda')}>
              {upcoming.length > UPCOMING_LIMIT
                ? `Ver agenda e mais ${upcoming.length - UPCOMING_LIMIT}`
                : 'Ver agenda'} <ArrowRight size={15}/>
            </button>}
          </article>}
        </div>}

        {(data.sales || data.cash) && <>
          <h3>Agora na arena</h3>

          <div className="dash-metrics">
            {data.sales && <Metric
              label="Comandas e vendas abertas"
              value={data.sales.openCount}
              icon={ShoppingBag}
              onClick={go('sales')}/>}

            {tables && tables.occupied + tables.free > 0 && <Metric
              label="Mesas ocupadas"
              value={tables.occupied}
              detail={`${tables.free} ${tables.free === 1
                ? 'livre' : 'livres'}`}
              icon={LayoutGrid}
              onClick={go('sales')}/>}

            {data.cash && <Metric
              label={data.cash.scope === 'ALL'
                ? 'Caixas abertos' : 'Meus caixas abertos'}
              value={data.cash.openCount}
              icon={Wallet}
              onClick={go('cash')}/>}
          </div>
        </>}
      </>}

      {data && <>
        {(data.sales || data.receipts || data.expenses) && (
          <>
            <div className="dash-section-head">
              <h3>Resultados</h3>
              <div className="dash-filter-bar">

                {[
                  ['TODAY', 'Hoje'],
                  ['WEEK', '7 dias'],
                  ['MONTH', 'Este mês'],
                  ['CUSTOM', 'Personalizado'],
                ].map(([value, label]) =>
                  <button type="button"
                    className={mode === value ? 'selected' : ''}
                    key={value}
                    onClick={() => selectPeriod(value)}>
                    {value === 'CUSTOM' && <SlidersHorizontal size={15}/>}
                    {label}
                  </button>
                )}

              </div>
            </div>

            {showFilters && (
              <form className="dash-date-form"
                onSubmit={event => {
                  event.preventDefault();
                  setPeriod({ ...draft });
                  setShowFilters(false);
                }}>

                <label>
                  Data inicial
                  <input type="date" required
                    max={draft.to}
                    value={draft.from}
                    onChange={e => setDraft({
                      ...draft, from: e.target.value
                    })}/>
                </label>

                <label>
                  Data final
                  <input type="date" required
                    min={draft.from}
                    value={draft.to}
                    onChange={e => setDraft({
                      ...draft, to: e.target.value
                    })}/>
                </label>

                <button type="submit" className="dash-primary">
                  Aplicar filtros
                </button>
              </form>
            )}

            {current?.error && (
              <div className="dash-error" role="alert">
                {current.error}
                <button type="button" className="dash-secondary"
                  onClick={refresh}>
                  Tentar novamente
                </button>
              </div>
            )}

            {!current && <p role="status">Carregando resultados...</p>}

            {periodData && <div className="dash-metrics">

              {periodData.sales && <Metric
                label="Total vendido"
                value={formatCurrency(periodData.sales.totalAmount)}
                detail={periodData.sales.closedCount === 1
                  ? '1 venda concluída'
                  : `${periodData.sales.closedCount} vendas concluídas`}
                icon={ShoppingBag}
                tone="blue"
                onClick={go('sales')}/>}

              {periodData.receipts && <Metric
                label="Recebimentos líquidos"
                value={formatCurrency(periodData.receipts.netAmount)}
                detail={`Estornos: ${formatCurrency(periodData.receipts.reversedAmount)}`}
                icon={TrendingUp}
                tone="green"
                onClick={go('receivables')}/>}

              {periodData.expenses && <Metric
                label="Despesas pagas"
                value={formatCurrency(periodData.expenses.netAmount)}
                detail="Descontados os estornos do período"
                icon={TrendingDown}
                tone="red"
                onClick={go('payables')}/>}

              {periodData.financialResult != null && <Metric
                label="Resultado financeiro"
                value={formatCurrency(periodData.financialResult)}
                detail="Recebimentos menos despesas pagas"
                icon={Wallet}
                tone={periodData.financialResult.startsWith('-') ? 'red' : 'green'}/>}

            </div>}
          </>
        )}

        {(data.receivables || data.payables || data.credit) && (
          <>
            <h3>Financeiro em aberto</h3>

            <div className="dash-metrics">

              {data.receivables && <Metric
                label="Total a receber"
                value={formatCurrency(data.receivables.outstandingAmount)}
                detail={`${data.receivables.openCount} cobranças em aberto`}
                icon={HandCoins}
                tone="blue"
                onClick={go('receivables')}/>}

              {data.payables && <Metric
                label="Total a pagar"
                value={formatCurrency(data.payables.outstandingAmount)}
                detail={`${data.payables.openCount} despesas em aberto`}
                icon={Receipt}
                tone="red"
                onClick={go('payables')}/>}

              {data.credit && <Metric
                label="Fiado em aberto"
                value={formatCurrency(data.credit.outstandingAmount)}
                detail="Incluso no total a receber"
                icon={CreditCard}
                tone="orange"
                onClick={go('receivables')}/>}

              {data.membershipCharges && <Metric
                label="Mensalidades de associações"
                value={formatCurrency(data.membershipCharges.outstandingAmount)}
                detail="Inclusas no total a receber"
                icon={CalendarDays}
                tone="orange"
                onClick={go('associations')}/>}

              {data.tuitionCharges && <Metric
                label="Mensalidades de aulas"
                value={formatCurrency(data.tuitionCharges.outstandingAmount)}
                detail="Inclusas no total a receber"
                icon={CalendarDays}
                tone="orange"
                onClick={go('receivables')}/>}

            </div>
          </>
        )}

        {(data.associations || data.clients) && (
          <>
            <h3>Cadastros ativos</h3>

            <div className="dash-metrics">
              {data.clients && <Metric
                label="Clientes ativos"
                value={data.clients.activeCount}
                icon={Users}
                onClick={go('clients')}/>}

              {data.associations && <Metric
                label="Associações ativas"
                value={data.associations.activeMembers}
                detail={`${data.associations.activeGroups} grupos ativos`}
                icon={Users}
                onClick={go('associations')}/>}
            </div>
          </>
        )}

      </>}

      <h3>Acesso rápido</h3>

      <div className="dash-shortcuts">
        {shortcuts.map(([id, Icon]) => {
          const item = menuItems.find(menu => menu.id === id);

          if (!item) return null;

          return <button
            type="button"
            key={id}
            onClick={() => onNavigate(id)}>
            <Icon size={21}/>
            <span>{item.label}</span>
            <ArrowRight size={15}/>
          </button>;
        })}
      </div>

    </section>
  );
}
