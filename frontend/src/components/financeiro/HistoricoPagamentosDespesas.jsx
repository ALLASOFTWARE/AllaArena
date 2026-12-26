import React, { useEffect, useState } from 'react';
import { Eye, Search, RefreshCw, SlidersHorizontal, X } from 'lucide-react';

import Modal from '../Modal.jsx';
import PaginacaoLista from '../PaginacaoLista.jsx';
import contaPagarService from '../../services/contaPagarService.js';

import { hasPermission } from '../../utils/permissoes.js';

import EstornarDespesa, {
  readPendingExpenseReversal,
} from './EstornarDespesa.jsx';

import {
  formatCurrency,
  paymentMethodLabel,
  financialError,
} from '../../utils/financeiro.js';

import { receiptCents } from './receiptReversalUtils.js';

const initialFilters = {
  source: '',
  method: '',
  from: '',
  to: '',
};

const sourceLabels = {
  CASH_SESSION: 'Pelo caixa',
  EXTERNAL: 'Fora do caixa',
};

function formatDate(value, withTime = false) {
  if (!value) return '—';

  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    ...(withTime ? { timeStyle: 'short' } : {}),
  }).format(new Date(value));
}

function PaymentBalance({ payment }) {
  const reversed = receiptCents(payment.reversedAmount);
  const net = receiptCents(payment.netAmount);

  return (
    <div className="expense-payment-balance">
      <strong>{formatCurrency(payment.netAmount)}</strong>

      {reversed > 0n && (
        <>
          <small>
            Original: {formatCurrency(payment.amount)}
          </small>

          <small className="expense-reversed-value">
            Estornado: {formatCurrency(payment.reversedAmount)}
          </small>

          <span
            className={`payable-status payable-status--${net === 0n ? 'canceled' : 'partial'}`}
          >
            {net === 0n ? 'Estornado' : 'Estorno parcial'}
          </span>
        </>
      )}
    </div>
  );
}

// Detalhes do pagamento.

function DetalhesPagamento({
  id,
  user,
  payableId,
  blocked,
  onReverse,
  onClose,
}) {
    const [payment, setPayment] = useState(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;

        contaPagarService.getPayment(id)
        .then(result => {
            if (active) setPayment(result.payment);
        })
        .catch(error => {
            if (active) {
            setError(financialError(
                error,
                'Não foi possível consultar o pagamento.'
            ));
            }
        })
        .finally(() => {
            if (active) setLoading(false);
        });

        return () => {
        active = false;
        };
    }, [id]);

    const canReverse =
        payment &&
        !blocked &&
        hasPermission(user, 'payables.reverse') &&
        payment.allocations.some(item =>
            (!payableId || item.payableId === payableId) &&
            receiptCents(item.netAmount) > 0n
        );

    return (
        <Modal
        title="Detalhes do pagamento"
        onClose={onClose}
        >
        {loading && <p>Carregando pagamento...</p>}

        {error && (
            <p className="campo-erro" role="alert">
            {error}
            </p>
        )}

        {payment && (
            <div className="receipt-details">
            <div className="receipt-total">
                <span>Valor líquido pago</span>

                <PaymentBalance payment={payment} />
            </div>

            <div className="receipt-info">
                <div>
                <span>Origem</span>
                <strong>{sourceLabels[payment.source]}</strong>
                </div>

                <div>
                <span>Forma de pagamento</span>
                <strong>{paymentMethodLabel[payment.method]}</strong>
                </div>

                <div>
                <span>Data do pagamento</span>

                <strong>
                    {formatDate(
                    payment.paidAt,
                    payment.source === 'CASH_SESSION'
                    )}
                </strong>
                </div>

                <div>
                <span>Operador</span>
                <strong>{payment.actor?.name || '—'}</strong>
                </div>

                <div>
                <span>Registrado em</span>
                <strong>{formatDate(payment.createdAt, true)}</strong>
                </div>
            </div>

            {payment.note && (
                <p>
                <strong>Observação:</strong> {payment.note}
                </p>
            )}

            <h3>Despesas pagas</h3>

            {payment.allocations.map(item => (
                <div
                key={item.payableId}
                className="expense-payment-row"
                >
                <div>
                    <strong>
                    {item.payable?.description || 'Despesa'}
                    </strong>

                    <small>{item.payable?.category?.name}</small>
                </div>

                <PaymentBalance payment={item} />
                </div>
            ))}

            {payment.reversals?.length > 0 && (
                <>
                <h3>Estornos registrados</h3>

                {payment.reversals.map(reversal => (
                    <div
                    key={reversal.id}
                    className="expense-history-notice"
                    >
                    <strong>
                        {formatCurrency(reversal.amount)}
                    </strong>

                    <p>
                        {formatDate(reversal.createdAt, true)}
                        {' · '}
                        {reversal.actor?.name || '—'}
                    </p>

                    {reversal.reason && (
                        <p>{reversal.reason}</p>
                    )}

                    {reversal.allocations.map(item => (
                        <div key={item.payableId}>
                        {payment.allocations.find(
                            allocation =>
                            allocation.payableId === item.payableId
                        )?.payable?.description || 'Despesa'}
                        {' — '}
                        {formatCurrency(item.amount)}
                        </div>
                    ))}
                    </div>
                ))}
                </>
            )}

            {canReverse && (
            <button
                type="button"
                className="expense-danger-button"
                onClick={() => onReverse(payment)}
            >
                {payableId
                ? 'Estornar valor desta despesa'
                : 'Estornar pagamento'}
            </button>
            )}

            <div className="financial-actions">
                <button
                type="button"
                className="secondary"
                onClick={onClose}
                >
                Fechar
                </button>
            </div>
            </div>
        )}
        </Modal>
    );
    }

    // Histórico geral e por despesa.

    export default function HistoricoPagamentosDespesas({
        payableFilter,
        onClearPayable,
        user,
        csrf,
        onChanged,
        }) {
        const [draft, setDraft] = useState(initialFilters);
        const [filters, setFilters] = useState(initialFilters);
        const [page, setPage] = useState(1);
        const [revision, setRevision] = useState(0);

        const [payments, setPayments] = useState([]);
        const [hasMore, setHasMore] = useState(false);
        const [loading, setLoading] = useState(true);
        const [error, setError] = useState('');

        const [detailId, setDetailId] = useState(null);

        const [showFilters, setShowFilters] = useState(false);
        const activeFilters = Object.values(filters).filter(Boolean).length;

        const payableId = payableFilter?.id;

        const [showReversal, setShowReversal] = useState(false);

        const [reversalPayment, setReversalPayment] = useState(null);

       const [pendingReversal, setPendingReversal] = useState(
  () => readPendingExpenseReversal(user)
);

        const [reversalError, setReversalError] = useState('');

        useEffect(() => {
            let active = true;

            setLoading(true);
            setError('');
            setPayments([]);
            setHasMore(false);

            contaPagarService.listPayments({
            ...filters,
            page,
            payableId,
            })
            .then(result => {
                if (!active) return;

                setPayments(result.payments);
                setHasMore(result.hasMore);
            })
            .catch(error => {
                if (active) {
                setError(financialError(
                    error,
                    'Não foi possível consultar os pagamentos.'
                ));
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });

            return () => {
            active = false;
            };
        }, [filters, page, revision, payableId]);

        function change(event) {
            const { name, value } = event.target;

            setDraft(current => ({
            ...current,
            [name]: value,
            }));
        }

        function submit(event) {
            event.preventDefault();
            setPage(1);
            setFilters({ ...draft });
        }

        return (
            <div className="expense-payment-history">
                {reversalError && (
                    <p className="financial-feedback error" role="alert">
                        {reversalError}
                    </p>
                    )}

                    {pendingReversal && hasPermission(user, 'payables.reverse') && (
                    <div className="receivables-selection">
                        <span>Existe um estorno pendente de confirmação.</span>

                        <button
                        type="button"
                        onClick={() => {
                            setReversalPayment(null);
                            setShowReversal(true);
                        }}
                        >
                        Retomar estorno
                        </button>
                    </div>
                    )}
            {payableFilter && (
                <div className="receivables-selection">
                <strong>
                    Pagamentos de {payableFilter.description}
                </strong>

                <button
                    type="button"
                    className="secondary"
                    onClick={onClearPayable}
                >
                    <X size={16} />
                    Ver todos
                </button>
                </div>
            )}

            <div className="payables-history-bar">
                <button
                type="button"
                className="secondary"
                aria-expanded={showFilters}
                onClick={() => setShowFilters(value => !value)}
                >
                <SlidersHorizontal size={17} aria-hidden="true" />
                Filtros{activeFilters > 0 && ` (${activeFilters})`}
                </button>

                <button
                type="button"
                className="secondary bill-icon-button"
                disabled={loading}
                aria-label="Atualizar pagamentos"
                onClick={() => setRevision(value => value + 1)}
                >
                <RefreshCw size={17} />
                </button>
            </div>

            {showFilters && <form
                className="payables-filters"
                onSubmit={submit}
            >
                <label>
                Origem

                <select
                    name="source"
                    value={draft.source}
                    onChange={change}
                >
                    <option value="">Todas</option>
                    <option value="CASH_SESSION">Pelo caixa</option>
                    <option value="EXTERNAL">Fora do caixa</option>
                </select>
                </label>

                <label>
                Forma de pagamento

                <select
                    name="method"
                    value={draft.method}
                    onChange={change}
                >
                    <option value="">Todas</option>

                    {Object.entries(paymentMethodLabel).map(
                    ([value, label]) => (
                        <option key={value} value={value}>
                        {label}
                        </option>
                    )
                    )}
                </select>
                </label>

                <label>
                Data inicial

                <input
                    type="date"
                    name="from"
                    value={draft.from}
                    max={draft.to || undefined}
                    onChange={change}
                />
                </label>

                <label>
                Data final

                <input
                    type="date"
                    name="to"
                    value={draft.to}
                    min={draft.from || undefined}
                    onChange={change}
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
                    onClick={() => {
                    setDraft(initialFilters);
                    setFilters({ ...initialFilters });
                    setPage(1);
                    }}
                >
                    Limpar
                </button>
                </div>
            </form>}

            {error && (
                <p className="financial-feedback error" role="alert">
                {error}
                </p>
            )}

            <section className="payables-list" aria-busy={loading}>
                {loading ? (
                <p className="financial-empty">
                    Carregando pagamentos...
                </p>
                ) : !error && payments.length === 0 ? (
                <p className="financial-empty">
                    Nenhum pagamento encontrado.
                </p>
                ) : !error && (
                <table className="payables-table">
                    <thead>
                    <tr>
                        <th>Despesa</th>
                        <th>Data</th>
                        <th>Origem</th>
                        <th>Pagamento</th>
                        <th>Operador</th>
                        <th>Valor líquido</th>
                        <th>Ações</th>
                    </tr>
                    </thead>

                    <tbody>
                    {payments.map(payment => {
                        const balance = payment.selectedAllocation
                        || payment;

                        const items = payableFilter
                        ? [payment.selectedAllocation].filter(Boolean)
                        : payment.allocations;

                        return (
                        <tr key={payment.id}>
                            <td data-label="Despesa">
                            {items.slice(0, 2).map(item => (
                                <strong
                                className="expense-payment-name"
                                key={item.payableId}
                                >
                                {item.payable?.description}
                                </strong>
                            ))}

                            {items.length > 2 && (
                                <small>
                                + {items.length - 2} despesa(s)
                                </small>
                            )}
                            </td>

                            <td data-label="Data">
                            {formatDate(payment.paidAt)}
                            </td>

                            <td data-label="Origem">
                            {sourceLabels[payment.source]}
                            </td>

                            <td data-label="Pagamento">
                            {paymentMethodLabel[payment.method]}
                            </td>

                            <td data-label="Operador">
                            {payment.actor?.name || '—'}
                            </td>

                            <td data-label="Valor líquido">
                            <PaymentBalance payment={balance} />
                            </td>

                            <td data-label="Ações">
                            <button
                                type="button"
                                className="secondary"
                                onClick={() => setDetailId(payment.id)}
                            >
                                <Eye size={16} />
                                Detalhes
                            </button>
                            </td>
                        </tr>
                        );
                    })}
                    </tbody>
                </table>
                )}

                {!error && (page > 1 || hasMore) && (
                <PaginacaoLista
                    page={page}
                    hasMore={hasMore}
                    loading={loading}
                    onPageChange={setPage}
                />
                )}
            </section>

           {detailId && !showReversal && (
                <DetalhesPagamento
                    id={detailId}
                    user={user}
                    payableId={payableId}
                    blocked={Boolean(pendingReversal)}
                    onClose={() => setDetailId(null)}
                    onReverse={payment => {
                    setReversalError('');
                    setReversalPayment(payment);
                    setShowReversal(true);
                    }}
                />
                )}

                {showReversal && (
                <EstornarDespesa
                    payment={reversalPayment}
                    payableId={payableId}
                    user={user}
                    csrf={csrf}
                    pending={pendingReversal}
                    onPendingChange={setPendingReversal}
                    onClose={() => setShowReversal(false)}
                    onSaved={() => {
                    setShowReversal(false);
                    setDetailId(null);
                    setReversalError('');
                    setRevision(value => value + 1);
                    onChanged?.();
                    }}
                    onRejected={message => {
                    setShowReversal(false);
                    setDetailId(null);
                    setReversalError(message);
                    setRevision(value => value + 1);
                    onChanged?.();
                    }}
                />
                )}
            </div>
        );
        }