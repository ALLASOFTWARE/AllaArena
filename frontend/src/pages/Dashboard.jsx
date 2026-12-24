import React, { useEffect, useState } from 'react';

import {
  Wallet, TrendingUp, TrendingDown, ShoppingBag,
  Users, Package, Clock, AlertTriangle, CalendarDays,
  RefreshCw, SlidersHorizontal, ArrowRight,
  HandCoins, Receipt, CreditCard,
} from 'lucide-react';

import { api } from '../services/api.js';
import {
  formatCurrency, todayCivil,
} from '../utils/financeiro.js';

import './Dashboard.css';

function Metric({ label, value, icon: Icon, tone, detail, onClick }) {
  return (
    <article className={`dash-metric ${tone || ''}`}>
      <div className="dash-metric-top">
        <span>{label}</span>
        <div className="dash-icon"><Icon size={20}/></div>
      </div>

      <strong>{value}</strong>

      {detail && <small>{detail}</small>}

      {onClick && (
        <button type="button" className="dash-link" onClick={onClick}>
          Ver detalhes <ArrowRight size={15}/>
        </button>
      )}
    </article>
  );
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
  const [mode, setMode] = useState('MONTH');
  const [period, setPeriod] = useState(() => datesFor('MONTH'));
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
  const data = current?.data;

  useEffect(() => {
    let disposed = false;

    const params = new URLSearchParams(period);

    api(`/dashboard/summary?${params}`)
      .then(result => {
        if (!disposed) {
          setResponse({
            key, data: result.dashboard
          });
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

  const shortcuts = [
    ['sales', ShoppingBag],
    ['clients', Users],
    ['associations', CalendarDays],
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
          <p>Acompanhe os resultados e a operação da sua arena.</p>
        </div>

        <button type="button" className="dash-secondary"
          onClick={refresh}>
          <RefreshCw size={17}/> Atualizar
        </button>
      </header>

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

      {!current && (
        <div className="dash-notice" role="status">
          Carregando indicadores...
        </div>
      )}

      {current?.error && (
        <div className="dash-error" role="alert">
          {current.error}
          <button type="button" className="dash-secondary" onClick={refresh}>
            Tentar novamente
          </button>
        </div>
      )}

      {data && <>

        {(data.sales || data.receipts || data.expenses) && (
          <>
            <h3>Resultados do período</h3>

            <div className="dash-metrics">

              {data.sales && <Metric
                label="Total vendido"
                value={formatCurrency(data.sales.totalAmount)}
                detail={`${data.sales.closedCount} vendas concluídas`}
                icon={ShoppingBag}
                tone="blue"
                onClick={go('sales')}/>}

              {data.receipts && <Metric
                label="Recebimentos líquidos"
                value={formatCurrency(data.receipts.netAmount)}
                detail={`Estornos: ${formatCurrency(data.receipts.reversedAmount)}`}
                icon={TrendingUp}
                tone="green"
                onClick={go('receivables')}/>}

              {data.expenses && <Metric
                label="Despesas pagas"
                value={formatCurrency(data.expenses.netAmount)}
                detail="Descontados os estornos do período"
                icon={TrendingDown}
                tone="red"
                onClick={go('payables')}/>}

              {data.financialResult != null && <Metric
                label="Resultado financeiro"
                value={formatCurrency(data.financialResult)}
                detail="Recebimentos menos despesas pagas"
                icon={Wallet}
                tone={data.financialResult.startsWith('-') ? 'red' : 'green'}/>}

            </div>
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

        {(data.sales || data.cash || data.clients || data.associations) && (
          <>
            <h3>Operação atual</h3>

            <div className="dash-metrics">

              {data.sales && <Metric
                label="Comandas e vendas abertas"
                value={data.sales.openCount}
                icon={ShoppingBag}
                tone="blue"
                onClick={go('sales')}/>}

              {data.cash && <Metric
                label={data.cash.scope === 'ALL'
                  ? 'Caixas abertos' : 'Meus caixas abertos'}
                value={data.cash.openCount}
                icon={Wallet}
                tone="green"
                onClick={go('cash')}/>}

              {data.associations && <Metric
                label="Associações ativas"
                value={data.associations.activeMembers}
                detail={`${data.associations.activeGroups} grupos ativos`}
                icon={Users}
                tone="blue"
                onClick={go('associations')}/>}

              {data.clients && <Metric
                label="Clientes ativos"
                value={data.clients.activeCount}
                icon={Users}
                tone="blue"
                onClick={go('clients')}/>}

            </div>
          </>
        )}

        {(data.receivables || data.payables || data.stock) && (
          <>
            <h3>Alertas</h3>

            <div className="dash-alert-grid">

              {(data.receivables || data.payables) && <article className="dash-panel">

                <h4><Clock size={19}/> Vencimentos</h4>

                {data.receivables && (
                  <div className="dash-alert-row">
                    <div>
                      <strong>Contas a receber vencidas</strong>
                      <small>{data.receivables.overdueCount} cobranças</small>
                    </div>
                    <strong className="dash-red">
                      {formatCurrency(data.receivables.overdueAmount)}
                    </strong>
                  </div>
                )}

                {data.payables && (
                  <div className="dash-alert-row">
                    <div>
                      <strong>Contas a pagar vencidas</strong>
                      <small>{data.payables.overdueCount} despesas</small>
                    </div>
                    <strong className="dash-red">
                      {formatCurrency(data.payables.overdueAmount)}
                    </strong>
                  </div>
                )}

                {data.membershipCharges && (
                  <div className="dash-alert-row">
                    <div>
                      <strong>Mensalidades de associações vencidas</strong>
                      <small>Inclusas nas contas a receber</small>
                    </div>
                    <strong className="dash-red">
                      {formatCurrency(data.membershipCharges.overdueAmount)}
                    </strong>
                  </div>
                )}

                {data.tuitionCharges && (
                  <div className="dash-alert-row">
                    <div>
                      <strong>Mensalidades de aulas vencidas</strong>
                      <small>Inclusas nas contas a receber</small>
                    </div>
                    <strong className="dash-red">
                      {formatCurrency(data.tuitionCharges.overdueAmount)}
                    </strong>
                  </div>
                )}

              </article>}

              {data.stock && <article className="dash-panel">

                <h4><AlertTriangle size={19}/>
                  Estoque baixo ({data.stock.lowCount})
                </h4>

                {!data.stock.alerts.length && (
                  <p>Nenhum produto abaixo ou no limite mínimo.</p>
                )}

                {data.stock.alerts.map(item => (
                  <div className="dash-alert-row" key={item.id}>
                    <div>
                      <strong>{item.name}</strong>
                      <small>
                        Mínimo: {item.minimum.replace('.', ',')} {item.unit}
                      </small>
                    </div>

                    <strong className="dash-red">
                      {item.quantity.replace('.', ',')} {item.unit}
                    </strong>
                  </div>
                ))}

                {go('products') && (
                  <button type="button"
                    className="dash-link"
                    onClick={go('products')}>
                    Consultar estoque <ArrowRight size={15}/>
                  </button>
                )}

              </article>}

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
