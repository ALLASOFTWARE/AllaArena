import React, {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  Plus,
  Search,
  RefreshCw,
  X,
  SlidersHorizontal,
  Wallet,
  FileText,
  Clock,
  AlertCircle,
} from 'lucide-react';

import '../components/financeiro/financeiro.css';

import cobrancaService from '../services/cobrancaService.js';

import CampoInput from '../components/CampoInput.jsx';
import CampoSelect from '../components/CampoSelect.jsx';
import ClienteSearchSelect from '../components/ClienteSearchSelect.jsx';

import CadastroCobranca from '../components/financeiro/CadastroCobranca.jsx';
import CancelarCobranca from '../components/financeiro/CancelarCobranca.jsx';
import ReceberCobranca, { readPendingPayment } from '../components/financeiro/ReceberCobranca.jsx';
import HistoricoRecebimentos from '../components/financeiro/HistoricoRecebimentos.jsx';
import ModalFinanceiro from '../components/financeiro/ModalFinanceiro.jsx';
import TabelaCobrancas from '../components/financeiro/TabelaCobrancas.jsx';
import DetalhesCobranca from '../components/financeiro/DetalhesCobranca.jsx';

import {
  hasPermission,
} from '../utils/permissoes.js';

import {
  formatCurrency,
  financialError,
  chargeCategoryLabel,
} from '../utils/financeiro.js';

const initialFilters = {
  search: '',
  category: '',
  status: 'ALL',
  from: '',
  to: '',
  clientId: '',
};

// Os indicadores representam todas as cobranças do recorte,
// independentemente da página ou do filtro de situação.

function formatCount(value) {
  if (
    (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) ||
    (typeof value === 'string' && /^\d+$/.test(value))
  ) {
    return BigInt(value).toLocaleString('pt-BR');
  }

  return '—';
}

function IndicadoresReceber({ summary, loading, error, status }) {
  const items = [
    {
      label: 'Total de cobranças',
      value: formatCount(summary?.totalCount),
      icon: FileText,
      tone: 'total',
    },
    {
      label: 'Em aberto',
      value: formatCount(summary?.openCount),
      icon: Clock,
      tone: 'open',
    },
    {
      label: 'Vencidas',
      value: formatCount(summary?.overdueCount),
      icon: AlertCircle,
      tone: 'overdue',
    },
    {
      label: 'Total a receber',
      value: formatCurrency(summary?.outstandingAmount),
      icon: Wallet,
      tone: 'balance',
    },
  ];

  return (
    <div
      className="receivables-indicators"
      role="region"
      aria-label="Resumo de contas a receber"
      aria-busy={loading}
    >
      <div className="receivables-indicator-grid">
        {items.map(({ label, value, icon: Icon, tone }) => (
          <div
            className={`receivables-indicator receivables-indicator--${tone}`}
            key={tone}
          >
            <div className="receivables-indicator-info">
              <span>{label}</span>
              <strong>{loading || error ? '—' : value}</strong>
            </div>
            <div className="receivables-indicator-icon" aria-hidden="true">
              <Icon size={19} />
            </div>
          </div>
        ))}
      </div>
      {error ? (
        <p className="receivables-indicator-note error" role="alert">
          {error}
        </p>
      ) : status !== 'ALL' ? (
        <p className="receivables-indicator-note">
          Os indicadores consideram todas as situações dos demais filtros.
        </p>
      ) : null}
    </div>
  );
}

export default function ContasReceber({
  user,
  csrf,
}) {
  // Permissões

  const canRead = hasPermission(
    user, 'charges.read'
  );

  const canReadClients = hasPermission(
    user, 'clients.read'
  );

  const canCreate = hasPermission(
    user, 'charges.create'
  );

  const canCancel = hasPermission(
    user, 'charges.cancel'
  );

  const canReceive = hasPermission(user, 'payments.receive');
  const canReadCash = hasPermission(user, 'cash.read') || hasPermission(user, 'cash.read.all');

  // Estados

  const [tab, setTab] = useState('charges');
  const [advanced, setAdvanced] = useState(false);
  const [details, setDetails] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const syncingRef = useRef(false);
  const [charges, setCharges] = useState([]);
  const [selected, setSelected] = useState([]);
  const [receiveCharges, setReceiveCharges] = useState([]);
  const [showReceive, setShowReceive] = useState(() => Boolean(readPendingPayment(user)));
  const [lastPayment, setLastPayment] = useState(null);
  const [paymentCharges, setPaymentCharges] = useState([]);

  const [page, setPage] = useState(1);

  const [hasMore, setHasMore] = useState(false);

  const [filters, setFilters] = useState({
    ...initialFilters,
  });

  const [appliedFilters, setAppliedFilters] =
    useState({ ...initialFilters });

  const [filterClient, setFilterClient] =
    useState(null);

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const savingRef = useRef(false);

  const [message, setMessage] = useState(null);

  const [revision, setRevision] = useState(0);

  const [summaryResult, setSummaryResult] = useState(null);

  const {
    search: summarySearch,
    clientId: summaryClientId,
    category: summaryCategory,
    from: summaryFrom,
    to: summaryTo,
  } = appliedFilters;

  // Identifica exatamente o recorte consultado e impede exibir
  // o resumo de um filtro anterior enquanto outro carrega.
  const summaryKey = JSON.stringify([
    user.arena.id,
    revision,
    summarySearch,
    summaryClientId,
    summaryCategory,
    summaryFrom,
    summaryTo,
  ]);

  const summaryCurrent = summaryResult?.key === summaryKey;
  const summaryLoading = !summaryCurrent;
  const summary = summaryCurrent ? summaryResult.data : null;
  const summaryError = summaryCurrent ? summaryResult.error : '';

  const [showCreate, setShowCreate] = useState(false);

  const [cancelTarget, setCancelTarget] =
    useState(null);

  // Consultar cobranças

  useEffect(() => {
    if (!canRead) return;

    let active = true;

    setLoading(true);

    cobrancaService
      .list({
        ...appliedFilters,
        page,
      })
      .then(result => {
        if (!active) return;

        setCharges(result.charges);
        setSelected(previous => previous.map(item => result.charges.find(charge => charge.id === item.id) || item).filter(item => item.status === 'ACTIVE' && item.financialStatus !== 'PAID'));
        setHasMore(result.hasMore);
      })
      .catch(error => {
        if (!active) return;

        setCharges([]);
        setHasMore(false);

        setMessage({
          type: 'error',
          text: financialError(
            error,
            'Não foi possível consultar as cobranças.'
          ),
        });
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    canRead,
    page,
    appliedFilters,
    revision,
    user.arena.id,
  ]);

  // Consultar os totais no servidor, sem paginação e sem situação.

  useEffect(() => {
    if (!canRead) return;

    let active = true;

    cobrancaService.summary({
      search: summarySearch,
      clientId: summaryClientId,
      category: summaryCategory,
      from: summaryFrom,
      to: summaryTo,
    })
      .then(result => {
        if (!active) return;

        if (!result?.summary || typeof result.summary !== 'object') {
          throw new Error('Resumo financeiro inválido.');
        }

        setSummaryResult({
          key: summaryKey,
          data: result.summary,
          error: '',
        });
      })
      .catch(error => {
        if (!active) return;

        setSummaryResult({
          key: summaryKey,
          data: null,
          error: financialError(
            error,
            'Não foi possível consultar os indicadores. Use Atualizar para tentar novamente.'
          ),
        });
      });

    return () => {
      active = false;
    };
  }, [
    canRead,
    summaryKey,
    summarySearch,
    summaryClientId,
    summaryCategory,
    summaryFrom,
    summaryTo,
  ]);

  // Filtros

  function changeFilter(event) {
    const { name, value } = event.target;

    setFilters(previous => ({
      ...previous,
      [name]: value,
    }));
  }

  function applyFilters(event) {
    event.preventDefault();

    if (
      filters.from &&
      filters.to &&
      filters.from > filters.to
    ) {
      setMessage({
        type: 'error',
        text: 'Informe um período válido.',
      });

      return;
    }

    setPage(1);

    setAppliedFilters({
      ...filters,
      clientId: filterClient?.id || '',
    });
  }

  function clearFilters() {
    setFilters({ ...initialFilters });

    setAppliedFilters({ ...initialFilters });

    setFilterClient(null);

    setPage(1);
  }

  // Operações financeiras

  async function runMutation(
    operation,
    successMessage
  ) {
    if (savingRef.current) return false;

    savingRef.current = true;

    setSaving(true);
    setMessage(null);

    try {
      await operation();

      setShowCreate(false);
      setCancelTarget(null);

      setPage(1);
      setRevision(previous => previous + 1);

      setMessage({
        type: 'success',
        text: successMessage,
      });

      return true;
    } catch (error) {
      setMessage({
        type: 'error',
        text: financialError(
          error,
          'Não foi possível confirmar a operação. Consulte o histórico antes de iniciar outra.'
        ),
      });

      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function createCharge(data) {
    return runMutation(
      () => cobrancaService.create(data, csrf),

      'Cobrança cadastrada com sucesso.'
    );
  }

  function cancelCharge(id, data) {
    return runMutation(
      () => cobrancaService.cancel(
        id,
        data,
        csrf
      ),

      'Cobrança cancelada com sucesso.'
    );
  }

  function clientOf(charge) {
    return charge.clientId || charge.client?.id || null;
  }

  function isOpenCharge(charge) {
    return charge.status === 'ACTIVE' &&
      charge.financialStatus !== 'PAID' &&
      Boolean(clientOf(charge));
  }

  function selectCharge(charge, checked) {
    if (syncingRef.current || showReceive || saving) return;

    if (!checked) {
      setSelected(items => items.filter(item => item.id !== charge.id));
      return;
    }

    if (!isOpenCharge(charge)) {
      setMessage({
        type: 'error',
        text: 'Selecione uma cobrança em aberto vinculada a um cliente.',
      });
      return;
    }

    if (selected.some(item => clientOf(item) !== clientOf(charge))) {
      setMessage({
        type: 'error',
        text: 'Selecione apenas cobranças do mesmo cliente para receber juntas.',
      });
      return;
    }

    setMessage(null);
    setSelected(items => items.some(item => item.id === charge.id)
      ? items
      : [...items, charge]);
  }

  async function syncSelection(items, openAfter = false, individual = false) {
    if (!items.length || syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);

    try {
      const results = await Promise.all(
        items.map(item => cobrancaService.get(item.id))
      );
      const current = results.map(result => result.charge).filter(isOpenCharge);

      if (!individual) setSelected(current);

      if (current.length !== items.length) {
        setMessage({
          type: 'error',
          text: 'Algumas cobranças já não estão em aberto ou não possuem cliente.',
        });
      }

      if (!openAfter || !current.length) return;

      const clientId = clientOf(current[0]);
      if (current.some(item => clientOf(item) !== clientId)) {
        setMessage({
          type: 'error',
          text: 'Receba cobranças de um único cliente por vez.',
        });
        return;
      }

      setReceiveCharges(current);
      setShowReceive(true);
    } catch (error) {
      setMessage({
        type: 'error',
        text: financialError(error, 'Não foi possível atualizar os saldos selecionados.'),
      });
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }

  function closeReceive() {
    setShowReceive(false);
    setReceiveCharges([]);
  }

  function handleReceiptResult(payment, success) {
    setRevision(value => value + 1);
    if (!success) return;

    const paidIds = new Set(
      (payment?.allocations || []).map(item => item.chargeId)
    );

    setPaymentCharges(receiveCharges);
    setLastPayment(payment);

    // Remove as cobranças incluídas neste recebimento,
    // sem descartar seleções de outras páginas.
    setSelected(items => items.filter(item => !paidIds.has(item.id)));

    closeReceive();
    setTab('payments');
    setMessage({ type: 'success', text: 'Recebimento confirmado.' });
  }

  function refresh() {
    setRevision(value => value + 1);
    if (selected.length) syncSelection(selected);
  }

  function selectedTotal() {
    const total = selected.reduce((sum, charge) => {
      const [whole, fraction] = charge.outstandingAmount.split('.');
      return sum + BigInt(whole) * 100n + BigInt((fraction || '').padEnd(2, '0'));
    }, 0n);
    return `${total / 100n}.${String(total % 100n).padStart(2, '0')}`;
  }
  if (!canRead) return <p>Você não possui acesso às contas a receber.</p>;
  return <div className="financial-page receivables-page">
    {canCreate && canReadClients && <button type="button" className="receivables-new" disabled={saving || showReceive} onClick={() => setShowCreate(true)}><Plus size={18}/> Nova cobrança</button>}
    {canCreate && !canReadClients && <p>Para cadastrar cobranças, solicite também a permissão de consulta de clientes.</p>}
    {message && <div className={`financial-feedback ${message.type}`} role="status">{message.text}</div>}
    <div className="receivables-tabs" role="tablist" aria-label="Contas a receber">
      <button type="button" role="tab" aria-selected={tab === 'charges'} className={tab === 'charges' ? 'active' : ''} onClick={() => setTab('charges')}>Cobranças</button>
      <button type="button" role="tab" aria-selected={tab === 'payments'} className={tab === 'payments' ? 'active' : ''} onClick={() => setTab('payments')}>Recebimentos</button>
    </div>
    {tab === 'charges' ? <>
      <form className="receivables-filterbar" onSubmit={applyFilters}>
        <div className="filter-search"><Search size={18} className="filter-search-icon"/><input name="search" aria-label="Buscar por cliente ou descrição" placeholder="Buscar cliente ou descrição" value={filters.search} maxLength={120} onChange={changeFilter}/><button type="submit" className="receivables-inline-search" aria-label="Buscar cobranças" disabled={loading || saving}><Search size={18}/></button></div>
        <select className="receivables-desktop-status" aria-label="Situação" name="status" value={filters.status} onChange={changeFilter}>
          <option value="ALL">Todas as situações</option><option value="OPEN">Em aberto</option><option value="OVERDUE">Vencidas</option><option value="PARTIAL">Parciais</option><option value="PAID">Quitadas</option><option value="CANCELED">Canceladas</option>
        </select>
        <button type="submit" className="receivables-desktop-search" disabled={loading || saving}>Buscar</button>
        <button type="button" className="secondary" aria-label="Filtros de cobranças" aria-expanded={advanced} onClick={() => setAdvanced(value => !value)}><SlidersHorizontal size={17}/><span>Filtros</span></button>
        <button type="button" className="secondary" aria-label="Atualizar cobranças" onClick={refresh} disabled={loading || saving || syncing}><RefreshCw size={17}/><span>Atualizar</span></button>
        {advanced && <div className="receivables-advanced">
          <div className="financial-fields-grid"><CampoSelect className="receivables-mobile-status" label="Situação" name="status" value={filters.status} onChange={changeFilter} placeholder="" options={[{value:'ALL',label:'Todas'}, {value:'OPEN',label:'Em aberto'}, {value:'OVERDUE',label:'Vencidas'}, {value:'PARTIAL',label:'Parciais'}, {value:'PAID',label:'Quitadas'}, {value:'CANCELED',label:'Canceladas'}]}/><CampoSelect label="Categoria" name="category" placeholder="Todas as categorias" value={filters.category} onChange={changeFilter} options={Object.entries(chargeCategoryLabel).map(([value, label]) => ({ value, label }))}/>
          <CampoInput label="Competência inicial" name="from" type="date" value={filters.from} onChange={changeFilter}/><CampoInput label="Competência final" name="to" type="date" value={filters.to} onChange={changeFilter}/></div>
          {canReadClients && <ClienteSearchSelect label="Filtrar por cliente" value={filterClient} onChange={setFilterClient} activeOnly={false}/>}
          <div className="financial-actions"><button type="submit" disabled={loading || saving}>Aplicar filtros</button><button type="button" className="secondary" disabled={loading || saving} onClick={clearFilters}><X size={16}/> Limpar filtros</button></div>
        </div>}
      </form>
      <IndicadoresReceber
        summary={summary}
        loading={summaryLoading}
        error={summaryError}
        status={appliedFilters.status}
      />
      {selected.length > 0 && <div className="receivables-selection" role="status"><div><strong>{selected.length} {selected.length === 1 ? 'cobrança selecionada' : 'cobranças selecionadas'}</strong><span>Saldo total: {formatCurrency(selectedTotal())}</span></div><div className="receivables-selection-actions"><button type="button" className="secondary" disabled={syncing || showReceive} onClick={() => setSelected([])}>Limpar seleção</button><button type="button" disabled={syncing || saving || showReceive} onClick={() => syncSelection(selected, true)}><Wallet size={17}/>{syncing ? 'Atualizando...' : 'Receber selecionadas'}</button></div></div>}
      <TabelaCobrancas charges={charges} selected={selected} canReceive={canReceive} canCancel={canCancel} disabled={saving || showReceive || syncing} loading={loading} page={page} hasMore={hasMore} onPage={setPage} onSelect={selectCharge} onDetails={setDetails} onCancel={setCancelTarget} onReceive={charge => syncSelection([charge], true, true)}/>
    </> : (hasPermission(user, 'payments.read') || lastPayment) ? <HistoricoRecebimentos payment={lastPayment} charges={paymentCharges} canRead={hasPermission(user, 'payments.read')}
          user={user}
          csrf={csrf}
          canReverse={hasPermission(user, 'payments.reverse')}
          canReadCash={canReadCash}
          onReversed={() => {
            setLastPayment(null);
            setPaymentCharges([]);
            setSelected([]);
            setRevision(value => value + 1);
            setMessage({ type: 'success', text: 'Estorno confirmado.' });
          }}
          refreshKey={revision}
        /> : <section><p>Você não possui permissão para consultar recebimentos.</p></section>}
    {showCreate && canCreate && canReadClients && <ModalFinanceiro label="Nova cobrança" locked={saving} onClose={() => setShowCreate(false)}>{message?.type === 'error' && <div className="financial-feedback error" role="alert">{message.text}</div>}<CadastroCobranca busy={saving} onSave={createCharge} onCancel={() => setShowCreate(false)}/></ModalFinanceiro>}
    {cancelTarget && canCancel && <ModalFinanceiro label="Cancelar cobrança" locked={saving} onClose={() => setCancelTarget(null)}>{message?.type === 'error' && <div className="financial-feedback error" role="alert">{message.text}</div>}<CancelarCobranca key={cancelTarget.id} charge={cancelTarget} busy={saving} onConfirm={cancelCharge} onCancel={() => setCancelTarget(null)}/></ModalFinanceiro>}
    {details && <ModalFinanceiro label="Detalhes da cobrança" onClose={() => setDetails(null)}><DetalhesCobranca charge={details} onClose={() => setDetails(null)}/></ModalFinanceiro>}
    {showReceive && canReceive && (
      <ModalFinanceiro
        label="Registrar pagamento"
        locked
        onClose={() => {}}
      >
        <ReceberCobranca
          user={user}
          csrf={csrf}
          charges={receiveCharges}
          canReadClients={canReadClients}
          canReadCash={canReadCash}
          onClose={closeReceive}
          onResult={handleReceiptResult}
        />
      </ModalFinanceiro>
    )}
  </div>;
}
