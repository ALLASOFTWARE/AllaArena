import React, { useEffect, useState } from 'react';

import {
  FileText,
  Clock,
  AlertCircle,
  Wallet,
  Search,
  RefreshCw,
  Plus,
  Tags,
  Eye,
} from 'lucide-react';

import contaPagarService from '../services/contaPagarService.js';
import PaginacaoLista from '../components/PaginacaoLista.jsx';

import { hasPermission } from '../utils/permissoes.js';

import CadastroDespesa, {
  CategoriasDespesa,
} from '../components/financeiro/CadastroDespesa.jsx';
import DetalhesDespesa from '../components/financeiro/DetalhesDespesa.jsx';
import HistoricoPagamentosDespesas from '../components/financeiro/HistoricoPagamentosDespesas.jsx';
import PagarDespesa, {
  readPendingExpensePayment,
} from '../components/financeiro/PagarDespesa.jsx';
import RecorrenciasDespesas from '../components/financeiro/RecorrenciasDespesas.jsx';

import {
  receiptCents,
} from '../components/financeiro/receiptReversalUtils.js';

import {
  formatCurrency,
  formatDateOnly,
  financialError,
} from '../utils/financeiro.js';

import '../components/financeiro/financeiro.css';
import './ContasPagar.css';

const initialFilters = {
  search: '',
  status: 'ALL',
  from: '',
  to: '',
};

const statusLabels = {
  PENDING: 'Pendente',
  PARTIAL: 'Pagamento parcial',
  OVERDUE: 'Vencida',
  PAID: 'Quitada',
  CANCELED: 'Cancelada',
};

function Indicators({ summary }) {
  const items = [
    {
      label: 'Total de despesas',
      value: summary?.totalCount,
      icon: FileText,
      tone: 'total',
    },
    {
      label: 'Em aberto',
      value: summary?.openCount,
      icon: Clock,
      tone: 'open',
    },
    {
      label: 'Vencidas',
      value: summary?.overdueCount,
      icon: AlertCircle,
      tone: 'overdue',
    },
    {
      label: 'Total a pagar',
      value: summary
        ? formatCurrency(summary.totalOutstandingAmount)
        : null,
      icon: Wallet,
      tone: 'balance',
    },
  ];

  return (
    <div className="receivables-indicators">
      <div className="receivables-indicator-grid">
        {items.map(({ label, value, icon: Icon, tone }) => (
          <div
            key={label}
            className={`receivables-indicator receivables-indicator--${tone}`}
          >
            <div className="receivables-indicator-info">
              <span>{label}</span>
              <strong>{value ?? '—'}</strong>
            </div>

            <div className="receivables-indicator-icon">
              <Icon size={19} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PayableStatus({ payable }) {
  return (
    <div className="payable-status-container">
      <span
        className={`payable-status payable-status--${payable.financialStatus.toLowerCase()}`}
      >
        {statusLabels[payable.financialStatus]}
      </span>

      {payable.isOverdue &&
        payable.financialStatus === 'PARTIAL' && (
          <small className="payable-overdue">
            Saldo vencido
          </small>
        )}
    </div>
  );
}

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

  const [draft, setDraft] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);

  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);

  const [payables, setPayables] = useState([]);
  const [summary, setSummary] = useState(null);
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
      setSummary(null);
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
    setFilters({ ...draft });
  }

  function clearFilters() {
    setDraft(initialFilters);
    setFilters({ ...initialFilters });
    setPage(1);
  }

  function isPayable(item) {
    return item.status === 'ACTIVE'
        && receiptCents(item.outstandingAmount) > 0n;
    }

    const selectedPayables = payables.filter(
    item => selectedIds.includes(item.id) && isPayable(item)
    );

    function startPayment(items) {
    if (!canPay || pendingPayment || !items.length) return;

    setPaymentFeedback('');
    setPaymentPayables(items);
    setModal('pay');
    }

    const navigation = (
    <div className="receivables-tabs">
        <button
        type="button"
        className={tab === 'expenses' ? 'active' : ''}
        onClick={() => setTab('expenses')}
        >
        Despesas
        </button>

        <button
        type="button"
        className={tab === 'payments' ? 'active' : ''}
        onClick={() => {
            setHistoryPayable(null);
            setTab('payments');
        }}
        >
        Pagamentos
        </button>

        <button
        type="button"
        className={tab === 'recurring' ? 'active' : ''}
        onClick={() => setTab('recurring')}
        >
        Recorrências
        </button>
    </div>
    );

    if (tab === 'recurring') {
  return (
    <div className="financial-page payables-page">
      {navigation}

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
        {navigation}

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
      {navigation}

        <div className="payables-header-actions">
            {canManageCategories && (
                <button
                type="button"
                className="secondary"
                onClick={() => setModal('categories')}
                >
                <Tags size={17} />
                Categorias
                </button>
            )}

            {canCreate && (
                <button
                type="button"
                onClick={() => setModal('create')}
                >
                <Plus size={17} />
                Nova despesa
                </button>
            )}
            </div>

      {/* Filtros */}

      <form
        className="payables-filters"
        onSubmit={applyFilters}
      >
        <label className="payables-search">
          Buscar despesa

          <input
            name="search"
            placeholder="Descrição, favorecido ou categoria"
            value={draft.search}
            onChange={changeFilter}
            maxLength={120}
          />
        </label>

        <label>
          Situação

          <select
            name="status"
            value={draft.status}
            onChange={changeFilter}
          >
            <option value="ALL">Todas</option>
            <option value="OPEN">Em aberto</option>
            <option value="PENDING">Pendentes</option>
            <option value="PARTIAL">Pagamento parcial</option>
            <option value="OVERDUE">Vencidas</option>
            <option value="PAID">Quitadas</option>
            <option value="CANCELED">Canceladas</option>
          </select>
        </label>

        <thead>
            <tr>
            </tr>
            </thead>



        <label>
          Competência inicial

          <input
            type="date"
            name="from"
            value={draft.from}
            max={draft.to || undefined}
            onChange={changeFilter}
          />
        </label>

        <label>
          Competência final

          <input
            type="date"
            name="to"
            value={draft.to}
            min={draft.from || undefined}
            onChange={changeFilter}
          />
        </label>

        <div className="payables-filter-actions">
          <button type="submit">
            <Search size={17} />
            Buscar
          </button>

          <button
            type="button"
            className="secondary"
            onClick={clearFilters}
          >
            Limpar
          </button>

          <button
            type="button"
            className="secondary"
            disabled={loading}
            aria-label="Atualizar despesas"
            onClick={() => setRevision(value => value + 1)}
          >
            <RefreshCw size={17} />
          </button>
        </div>
      </form>

      {/* Indicadores */}

      <Indicators summary={summary} />

      {error && (
        <p
          className="financial-feedback error"
          role="alert"
        >
          {error}
        </p>
      )}

      {paymentFeedback && (
        <p className="financial-feedback error" role="alert">
            {paymentFeedback}
        </p>
        )}

        {canPay && pendingPayment && (
        <div className="receivables-selection">
            <span>Existe um pagamento com resultado não confirmado.</span>

            <button
            type="button"
            onClick={() => setModal('pay')}
            >
            Retomar pagamento
            </button>
        </div>
        )}

        {canPay && !pendingPayment && selectedPayables.length > 0 && (
        <div className="receivables-selection">
            <strong>
            {selectedPayables.length} despesa(s) selecionada(s)
            </strong>

            <button
            type="button"
            onClick={() => startPayment(selectedPayables)}
            >
            <Wallet size={17} />
            Pagar selecionadas
            </button>
        </div>
        )}

      {/* Lista */}

      <section
        className="payables-list"
        aria-busy={loading}
      >
        {loading ? (
          <p className="financial-empty" role="status">
            Carregando despesas...
          </p>
        ) : !error && payables.length === 0 ? (
          <p className="financial-empty">
            Nenhuma despesa encontrada.
          </p>
        ) : !error && (
          <table className="payables-table">
            <thead>
              <tr>
                <th>Despesa</th>
                <th>Vencimento</th>
                <th>Valor original</th>
                <th>Pago</th>
                <th>Saldo</th>
                <th>Situação</th>
                <th>Ações</th>
              </tr>
            </thead>

            <tbody>
              {payables.map(payable => (
                <tr key={payable.id}>
                  <td data-label="Despesa">
                    {canPay && !pendingPayment && isPayable(payable) && (
                        <input
                            className="expense-checkbox"
                            type="checkbox"
                            aria-label={`Selecionar ${payable.description}`}
                            checked={selectedIds.includes(payable.id)}
                            onChange={event => {
                            const checked = event.target.checked;

                            setSelectedIds(current => checked
                                ? [...current, payable.id]
                                : current.filter(id => id !== payable.id)
                            );
                            }}
                        />
                        )}
                    <strong>{payable.description}</strong>

                    <small>
                      {payable.category?.name}
                    </small>

                    {payable.beneficiary && (
                      <small>{payable.beneficiary}</small>
                    )}
                  </td>

                  <td data-label="Vencimento">
                    {payable.dueDate
                      ? formatDateOnly(payable.dueDate)
                      : '—'}
                  </td>

                  <td data-label="Valor original">
                    {formatCurrency(payable.amount)}
                  </td>

                  <td data-label="Pago">
                    {formatCurrency(payable.paidAmount)}
                  </td>

                  <td data-label="Saldo">
                    <strong>
                      {formatCurrency(payable.outstandingAmount)}
                    </strong>
                  </td>

                    <td data-label="Situação">
                    <PayableStatus payable={payable} />
                    </td>

                    <td data-label="Ações">
                        {canPay && !pendingPayment && isPayable(payable) && (
                        <button
                            type="button"
                            onClick={() => startPayment([payable])}
                        >
                            <Wallet size={16} />
                            Pagar
                        </button>
                        )}
                    <button
                        type="button"
                        className="secondary"
                        onClick={() => {
                        setSelectedPayable(payable);
                        setModal('details');
                        }}
                    >
                        <Eye size={16} />
                        Detalhes
                    </button>
                    </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {!error && (
          <PaginacaoLista
            page={page}
            hasMore={hasMore}
            loading={loading}
            onPageChange={setPage}
          />
        )}

        </section>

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