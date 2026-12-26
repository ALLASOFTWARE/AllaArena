import React, { useEffect, useRef, useState } from 'react';

import {
  Wallet,
  Plus,
  Tags,
} from 'lucide-react';

import contaPagarService from '../services/contaPagarService.js';
import CampoInput from '../components/CampoInput.jsx';

import { hasPermission } from '../utils/permissoes.js';

import CadastroDespesa, {
  CategoriasDespesa,
} from '../components/financeiro/CadastroDespesa.jsx';
import DetalhesDespesa from '../components/financeiro/DetalhesDespesa.jsx';
import HistoricoPagamentosDespesas from '../components/financeiro/HistoricoPagamentosDespesas.jsx';
import PagarDespesa, {
  readPendingExpensePayment,
} from '../components/financeiro/PagarDespesa.jsx';
import ListaContas, {
  BarraSelecao,
  BuscaContas,
  FiltroSituacao,
  ResumoContas,
} from '../components/financeiro/ListaContas.jsx';
import RecorrenciasDespesas from '../components/financeiro/RecorrenciasDespesas.jsx';

import {
  receiptCents,
  receiptDecimal,
} from '../components/financeiro/receiptReversalUtils.js';

import {
  financialError,
} from '../utils/financeiro.js';

import '../components/financeiro/financeiro.css';
import './ContasPagar.css';

// A tela abre no que falta pagar. As demais situações ficam a um toque.
const initialFilters = {
  search: '',
  status: 'OPEN',
  from: '',
  to: '',
};

const statusOptions = [
  { value: 'OPEN', label: 'Em aberto', countKey: 'openCount' },
  { value: 'OVERDUE', label: 'Vencidas', countKey: 'overdueCount' },
  { value: 'PENDING', label: 'Pendentes' },
  { value: 'PARTIAL', label: 'Parciais' },
  { value: 'PAID', label: 'Quitadas', countKey: 'paidCount' },
  { value: 'CANCELED', label: 'Canceladas', countKey: 'canceledCount' },
  { value: 'ALL', label: 'Todas', countKey: 'totalCount' },
];

export default function ContasPagar({ user, csrf }) {
  const [modal, setModal] = useState(null);

  const [selectedPayable, setSelectedPayable] = useState(null);

  const canCreate = hasPermission(
    user,
    'payables.create'
  );

  const canManageCategories = hasPermission(
    user,
    'expenses.categories.manage'
  );

  const [advanced, setAdvanced] = useState(false);
  const [draft, setDraft] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);

  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);

  const [payables, setPayables] = useState([]);
  const [summary, setSummary] = useState(null);
  const summaryScope = useRef('');
  const [hasMore, setHasMore] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paymentPayables, setPaymentPayables] = useState([]);

  const [tab, setTab] = useState('expenses');

  const [historyPayable, setHistoryPayable] = useState(null);

  const [selectedIds, setSelectedIds] = useState([]);
  const [pendingPayment, setPendingPayment] = useState(
    () => readPendingExpensePayment(user)
    );

  const [paymentFeedback, setPaymentFeedback] = useState('');

  const canPay = hasPermission(user, 'payables.pay');

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError('');

      // Trocar de situação não muda o total; ele só some quando o recorte muda.
      const scope = JSON.stringify([filters.search, filters.from, filters.to]);
      if (summaryScope.current !== scope) setSummary(null);
      summaryScope.current = scope;

      setPayables([]);
      setHasMore(false);
      setSelectedIds([]);

      try {
        const [list, totals] = await Promise.all([
          contaPagarService.list({
            ...filters,
            page,
          }),

          contaPagarService.summary(filters),
        ]);

        if (!active) return;

        setPayables(list.payables);
        setHasMore(list.hasMore);
        setSummary(totals.summary);
      } catch (error) {
        if (!active) return;

        setSummary(null);
        setError(
          financialError(
            error,
            'Não foi possível consultar as despesas.'
          )
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [filters, page, revision]);

  function changeFilter(event) {
    const { name, value } = event.target;

    setDraft(current => ({
      ...current,
      [name]: value,
    }));
  }

  function applyFilters(event) {
    event.preventDefault();

    setPage(1);
    setFilters({ ...draft, status: filters.status });
  }

  function changeStatus(status) {
    setPage(1);
    setFilters(current => ({ ...current, status }));
  }

  function clearFilters() {
    setDraft(initialFilters);
    setFilters({ ...initialFilters, status: filters.status });
    setPage(1);
  }

  function isPayable(item) {
    return item.status === 'ACTIVE' &&
      receiptCents(item.outstandingAmount) > 0n;
  }

  const canAct = item => canPay && !pendingPayment && isPayable(item);

  const selectedPayables = payables.filter(
    item => selectedIds.includes(item.id) && isPayable(item)
  );

  const selectedTotal = receiptDecimal(selectedPayables.reduce(
    (sum, item) => sum + receiptCents(item.outstandingAmount),
    0n
  ));

  function selectPayable(payable, checked) {
    setSelectedIds(current => checked
      ? [...current, payable.id]
      : current.filter(id => id !== payable.id)
    );
  }

  function startPayment(items) {
    if (!canPay || pendingPayment || !items.length) return;

    setPaymentFeedback('');
    setPaymentPayables(items);
    setModal('pay');
  }

  function changeTab(value) {
    if (value === 'payments') setHistoryPayable(null);
    setTab(value);
  }

  const toolbar = (
    <div className="bill-toolbar">
      <div className="receivables-tabs" role="tablist" aria-label="Contas a pagar">
        {[['expenses', 'Despesas'], ['payments', 'Pagamentos'], ['recurring', 'Recorrências']].map(([value, label]) => (
          <button
            type="button"
            role="tab"
            key={value}
            aria-selected={tab === value}
            className={tab === value ? 'active' : ''}
            onClick={() => changeTab(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'expenses' && (canManageCategories || canCreate) && (
        <div className="bill-toolbar-actions">
          {canManageCategories && (
            <button type="button" className="secondary" onClick={() => setModal('categories')}>
              <Tags size={17} aria-hidden="true" /> Categorias
            </button>
          )}
          {canCreate && (
            <button type="button" onClick={() => setModal('create')}>
              <Plus size={18} aria-hidden="true" /> Nova despesa
            </button>
          )}
        </div>
      )}
    </div>
  );

  if (tab === 'recurring') {
    return (
      <div className="financial-page payables-page">
        {toolbar}

        <RecorrenciasDespesas
          key={`${user.arena.id}:${user.id}`}
          user={user}
          csrf={csrf}
          onChanged={() => setRevision(value => value + 1)}
        />
      </div>
    );
  }

  if (tab === 'payments') {
    return (
      <div className="financial-page payables-page">
        {toolbar}

        <HistoricoPagamentosDespesas
          key={historyPayable?.id || 'all'}
          payableFilter={historyPayable}
          onClearPayable={() => setHistoryPayable(null)}
          user={user}
          csrf={csrf}
          onChanged={() => setRevision(value => value + 1)}
        />
      </div>
    );
  }

  return (
    <div className="financial-page payables-page">
      {toolbar}

      {error && (
        <p className="financial-feedback error" role="alert">{error}</p>
      )}

      {paymentFeedback && (
        <p className="financial-feedback error" role="alert">{paymentFeedback}</p>
      )}

      {canPay && pendingPayment && (
        <div className="receivables-selection">
          <span>Existe um pagamento com resultado não confirmado.</span>
          <button type="button" onClick={() => setModal('pay')}>Retomar pagamento</button>
        </div>
      )}

      <ResumoContas
        label="Total a pagar"
        amount={summary?.totalOutstandingAmount}
        overdueAmount={summary?.overdueOutstandingAmount}
        loading={loading && !summary}
      />

      <BuscaContas
        placeholder="Buscar despesa, favorecido ou categoria"
        value={draft.search}
        onChange={changeFilter}
        onSubmit={applyFilters}
        onClear={clearFilters}
        onRefresh={() => setRevision(value => value + 1)}
        open={advanced}
        onToggle={() => setAdvanced(value => !value)}
        activeCount={[filters.from, filters.to].filter(Boolean).length}
        busy={loading}
      >
        <div className="financial-fields-grid">
          <CampoInput label="Competência inicial" name="from" type="date" value={draft.from} max={draft.to || undefined} onChange={changeFilter} />
          <CampoInput label="Competência final" name="to" type="date" value={draft.to} min={draft.from || undefined} onChange={changeFilter} />
        </div>
      </BuscaContas>

      <FiltroSituacao
        options={statusOptions.map(({ countKey, ...option }) => ({ ...option, count: summary?.[countKey] }))}
        value={filters.status}
        onChange={changeStatus}
      />

      <ListaContas
        label="Lista de despesas"
        items={payables}
        loading={loading}
        error={Boolean(error)}
        emptyTitle="Nenhuma despesa encontrada"
        emptyText={filters.status === 'OPEN' ? 'Não há nada a pagar com estes filtros.' : 'Troque a situação ou ajuste os filtros.'}
        describe={payable => ({
          title: payable.description,
          subtitle: [payable.beneficiary, payable.category?.name].filter(Boolean).join(' · '),
        })}
        settledLabel="pago"
        actionLabel="Pagar"
        canAct={canAct}
        onAction={payable => startPayment([payable])}
        onDetails={payable => {
          setSelectedPayable(payable);
          setModal('details');
        }}
        selectedIds={selectedIds}
        onSelect={canPay && !pendingPayment ? selectPayable : undefined}
        page={page}
        hasMore={hasMore}
        onPage={setPage}
      />

      {canPay && !pendingPayment && selectedPayables.length > 0 && (
        <BarraSelecao count={selectedPayables.length} singular="despesa selecionada" plural="despesas selecionadas" total={selectedTotal}>
          <button type="button" className="secondary" onClick={() => setSelectedIds([])}>Limpar</button>
          <button type="button" onClick={() => startPayment(selectedPayables)}><Wallet size={17} aria-hidden="true" /> Pagar</button>
        </BarraSelecao>
      )}

        {(modal === 'create' || modal === 'edit') && (
        <CadastroDespesa
            payable={modal === 'edit' ? selectedPayable : null}
            csrf={csrf}
            onClose={() => setModal(null)}
            onSaved={() => {
            setModal(null);
            setPage(1);
            setRevision(value => value + 1);
            }}
        />
        )}

      {modal === 'categories' && (
        <CategoriasDespesa
          csrf={csrf}
          onClose={() => setModal(null)}
          onChanged={() => setRevision(value => value + 1)}
        />
      )}

      {modal === 'details' && selectedPayable && (
        <DetalhesDespesa
            id={selectedPayable.id}
            user={user}
            csrf={csrf}
            onClose={() => setModal(null)}
            onEdit={payable => {
            setSelectedPayable(payable);
            setModal('edit');
            }}
            onChanged={() => {
            setModal(null);
            setPage(1);
            setRevision(value => value + 1);
            }}
            onHistory={payable => {
            setHistoryPayable(payable);
            setModal(null);
            setTab('payments');
            }}
        />
        )}

        {modal === 'pay' && (
        <PagarDespesa
            payables={paymentPayables}
            user={user}
            csrf={csrf}
            pending={pendingPayment}
            onPendingChange={setPendingPayment}
            onClose={() => setModal(null)}
            onSaved={() => {
            setModal(null);
            setSelectedIds([]);
            setPaymentFeedback('');
            setRevision(value => value + 1);
            }}
            onRejected={message => {
            setModal(null);
            setPaymentFeedback(message);
            setRevision(value => value + 1);
            }}
        />
        )}
    </div>
  );
}