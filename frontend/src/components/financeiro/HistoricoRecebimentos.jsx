import React, {
  useEffect,
  useState,
} from 'react';

import {
  Search,
  RefreshCw,
  SlidersHorizontal,
  Eye,
  ReceiptText,
} from 'lucide-react';

import PaginacaoLista from '../PaginacaoLista.jsx';
import ModalFinanceiro from './ModalFinanceiro.jsx';
import EstornarRecebimento from './EstornarRecebimento.jsx';
import { receiptCents, mergeReceipt, readPendingReversal } from './receiptReversalUtils.js';

import pagamentoService from '../../services/pagamentoService.js';

import {
  formatCurrency,
  formatDateTime,
  paymentMethodLabel,
  financialError,
} from '../../utils/financeiro.js';

import './historicoRecebimentos.css';
import './estornoRecebimento.css';

const initialFilters = {
  search: '',
  method: '',
  from: '',
  to: '',
};

// Identificação dos clientes relacionados.

function getClientNames(payment, charges = []) {
  if (payment.clients?.length) {
    return payment.clients
      .map(client => client.name)
      .join(', ');
  }

  const names = new Set();

  for (const allocation of payment.allocations || []) {
    const charge =
      allocation.charge ||
      charges.find(
        item => item.id === allocation.chargeId
      );

    if (charge?.client?.name) {
      names.add(charge.client.name);
    }
  }

  if (names.size) {
    return [...names].join(', ');
  }

  return (
    payment.payer?.name ||
    payment.payerName ||
    'Cliente'
  );
}

function ReceiptAmount({ payment }) {
  const status = payment.reversalStatus;
  const reversed = status === 'PARTIAL' || status === 'FULL';
  return <span className="receipt-money-stack">
    <strong>{formatCurrency(payment.netAmount ?? payment.amount)}</strong>
    {reversed && <>
      <small>Original: {formatCurrency(payment.amount)}</small>
      <small className="receipt-reversed">Estornado: {formatCurrency(payment.reversedAmount)}</small>
      <span className={`receipt-reversal-status ${status === 'FULL' ? 'full' : ''}`}>
        {status === 'FULL' ? 'Estornado' : 'Estorno parcial'}
      </span>
    </>}
  </span>;
}

// Detalhes reutilizáveis do recebimento.

function DetalhesRecebimento({
  row,
  charges,
  canRead,
  canReverse,
  scoped,
  onReverse,
  onClose,
}) {
  const [payment, setPayment] = useState(row);
  const [ready, setReady] = useState(false);
  const [detailError, setDetailError] = useState('');
  useEffect(() => {
    if (!canRead) return;
    let active = true;
    pagamentoService.get(row.id).then(result => {
      if (!active) return;
      setPayment(mergeReceipt(row, result.payment, scoped));
      setReady(true);
    }).catch(err => {
      if (active) setDetailError(financialError(err, 'Não foi possível atualizar os detalhes.'));
    });
    return () => { active = false; };
  }, [row, canRead, scoped]);

  const eligible = ready && !payment.saleOrderId && payment.netAmount != null &&
    receiptCents(payment.netAmount) > 0n &&
    payment.allocations?.some(a => a.netAmount != null && receiptCents(a.netAmount) > 0n);

  return (
    <ModalFinanceiro
      label="Detalhes do recebimento"
      onClose={onClose}
    >
      <div className="receipt-details">

        {detailError && <p className="campo-erro" role="alert">{detailError}</p>}
        {canRead && !ready && !detailError && <p role="status">Atualizando recebimento...</p>}
        <div className="receipt-total">
          <span>Valor líquido recebido</span>
          <ReceiptAmount payment={payment} />
        </div>

        <div className="receipt-info">
          <div>
            <span>Cliente</span>

            <strong>
              {getClientNames(payment, charges)}
            </strong>
          </div>

          <div>
            <span>Forma de pagamento</span>

            <strong>
              {paymentMethodLabel[payment.method]}
            </strong>
          </div>

          <div>
            <span>Data e horário</span>

            <strong>
              {formatDateTime(payment.createdAt)}
            </strong>
          </div>

          {payment.actor?.name && (
            <div>
              <span>Operador</span>

              <strong>
                {payment.actor.name}
              </strong>
            </div>
          )}
        </div>

        {payment.method === 'CASH' &&
          payment.tenderedAmount != null && (
            <div className="receipt-info">

              <div>
                <span>Valor entregue</span>

                <strong>
                  {formatCurrency(
                    payment.tenderedAmount
                  )}
                </strong>
              </div>

              <div>
                <span>Troco</span>

                <strong>
                  {formatCurrency(
                    payment.changeAmount
                  )}
                </strong>
              </div>
            </div>
          )}

        <h3>Cobranças recebidas</h3>

        <div className="receipt-allocations">
          {(payment.allocations || []).map(item => {
            const charge =
              item.charge ||
              charges.find(
                charge =>
                  charge.id === item.chargeId
              );

            return (
              <div
                key={item.id || item.chargeId}
                className="receipt-allocation"
              >
                <span>
                  {charge?.description ||
                    'Cobrança vinculada'}
                </span>

                <span>
                  <ReceiptAmount payment={{ ...item, reversalStatus:
                    receiptCents(item.reversedAmount ?? '0') === 0n ? 'NONE' :
                    receiptCents(item.netAmount) === 0n ? 'FULL' : 'PARTIAL'
                  }} />
                </span>
              </div>
            );
          })}
        </div>

        {payment.reversals?.length > 0 && <>
          <h3>Estornos registrados</h3>
          <div>
            {payment.reversals.map(reversal => (
              <div key={reversal.id} className="receipt-reversal-event">
                <strong>{formatCurrency(reversal.amount)}</strong>
                <small>{formatDateTime(reversal.createdAt)}{reversal.actor?.name ? ` · ${reversal.actor.name}` : ''}</small>
                {reversal.reason && reversal.reason !== 'Estorno de recebimento' && <span>{reversal.reason}</span>}
              </div>
            ))}
          </div>
        </>}

        {payment.note && (
          <div className="receipt-observation">
            <span>Observação</span>

            <p>{payment.note}</p>
          </div>
        )}

        <small className="receipt-identifier">
          Identificador: {payment.id}
        </small>

        {payment.saleOrderId && <p className="receipt-id">Recebimento registrado no fechamento de uma venda. O estorno isolado está indisponível nesta etapa.</p>}
        <div className="receipt-footer">
          {canReverse && eligible && (
            <button type="button" className="secondary" onClick={() => onReverse(payment)}>
              Estornar recebimento
            </button>
          )}
          <button
            type="button"
            className="secondary"
            onClick={onClose}
          >
            Fechar
          </button>
        </div>
      </div>
    </ModalFinanceiro>
  );
}

// Histórico paginado.

export default function HistoricoRecebimentos({
  payment,
  charges = [],
  canRead = false,
  clientId,
  chargeId,
  refreshKey,
  user,
  csrf,
  canReverse = false,
  canReadCash = false,
  onReversed,
}) {
  const [draft, setDraft] =
    useState(initialFilters);

  const [filters, setFilters] =
    useState(initialFilters);

  const [payments, setPayments] =
    useState([]);

  const [page, setPage] = useState(1);

  const [hasMore, setHasMore] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [error, setError] = useState('');

  const [selected, setSelected] =
    useState(null);

  const [reload, setReload] = useState(0);
  const [reversing, setReversing] = useState(null);
  const [pending, setPending] = useState(() => readPendingReversal(user));
  const [resume, setResume] = useState(false);
  const [reversalError, setReversalError] = useState('');
  const scoped = Boolean(clientId || chargeId);
  const canResume = pending && (!scoped ||
    (pending.clientId === (clientId || null) && pending.chargeId === (chargeId || null)));

  useEffect(() => {
    setPending(readPendingReversal(user));
    setResume(false);
    setReversing(null);
    setReversalError('');
  }, [user?.id, user?.arena?.id, clientId, chargeId]);

  function closeReversal() {
    setResume(false);
    setReversing(null);
  }

  function reversalConfirmed() {
    setReversalError('');
    closeReversal();
    setSelected(null);
    setReload(value => value + 1);
    onReversed?.();
  }

  useEffect(() => {
    setPage(1);
    setSelected(null);
  }, [clientId, chargeId]);

  useEffect(() => {
    if (!canRead) {
      setPayments([]);
      setHasMore(false);
      return;
    }

    let active = true;

    async function load() {
      setLoading(true);
      setError('');
      setPayments([]);

      try {
        const response =
          await pagamentoService.list({
            ...filters,
            clientId,
            chargeId,
            page,
          });

        if (!active) return;

        setPayments(response.payments || []);
        setHasMore(response.hasMore === true);
      } catch (err) {
        if (!active) return;

        setHasMore(false);

        setError(
          financialError(
            err,
            'Não foi possível carregar os recebimentos.'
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
  }, [
    canRead,
    clientId,
    chargeId,
    filters,
    page,
    reload,
    refreshKey,
    payment?.id,
  ]);

  function updateFilter(field, value) {
    setDraft(current => ({
      ...current,
      [field]: value,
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

  // Preserva o comprovante imediato para operadores
  // autorizados a receber, mas sem acesso ao histórico.

  if (!canRead && !payment) {
    return null;
  }

  return (
    <section
      className="payment-history"
      aria-label="Histórico de recebimentos"
    >
      {reversalError && <p role="alert" className="financial-feedback error">{reversalError}</p>}
      {pending && canRead && (
        <div className="reversal-warning" role="status">
          Estorno com resultado não confirmado.
          {canReverse && canResume ? (
            <button type="button" className="secondary" onClick={() => setResume(true)}>Retomar estorno</button>
          ) : <p>Consulte Contas a receber para retomar a operação com a permissão necessária.</p>}
        </div>
      )}
      {payment && (!scoped || (!chargeId && payment.payerClientId === clientId)) && (
        <div className="latest-receipt">
          <ReceiptText size={20} />

          <div>
            <strong>
              Último recebimento confirmado
            </strong>

            <span>
              {formatCurrency(payment.amount)}
            </span>
          </div>

          <button
            type="button"
            className="secondary"
            onClick={() => {
              const items = (payment.allocations || []).filter(a =>
                (!chargeId || a.chargeId === chargeId) &&
                (!clientId || payment.payerClientId === clientId ||
                  charges.some(c => c.id === a.chargeId && (c.clientId || c.client?.id) === clientId)));
              setSelected(scoped ? mergeReceipt({ ...payment, allocations: items }, payment, true) : payment);
            }}
          >
            <Eye size={17} />
            Detalhes
          </button>
        </div>
      )}

      {canRead && (
        <>
          <form
            className="receipt-filters"
            onSubmit={applyFilters}
          >
            <div className="receipt-toolbar">

              <div className="receipt-search">
                <Search size={18} />

                <input
                  type="search"
                  aria-label="Buscar recebimentos"
                  placeholder="Buscar cliente ou descrição"
                  value={draft.search}
                  onChange={event =>
                    updateFilter(
                      'search',
                      event.target.value
                    )
                  }
                />
              </div>

              <button type="submit">
                Buscar
              </button>

              <button
                type="button"
                className="secondary"
                aria-label="Atualizar recebimentos"
                title="Atualizar recebimentos"
                disabled={loading}
                onClick={() =>
                  setReload(current => current + 1)
                }
              >
                <RefreshCw size={17} />
              </button>
            </div>

            <details className="receipt-filter-panel">
              <summary>
                <SlidersHorizontal size={17} />
                Filtros
              </summary>

              <div className="receipt-filter-fields">

                <label>
                  Forma de pagamento

                  <select
                    value={draft.method}
                    onChange={event =>
                      updateFilter(
                        'method',
                        event.target.value
                      )
                    }
                  >
                    <option value="">
                      Todas
                    </option>

                    {Object.entries(
                      paymentMethodLabel
                    ).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Data inicial

                  <input
                    type="date"
                    value={draft.from}
                    onChange={event =>
                      updateFilter(
                        'from',
                        event.target.value
                      )
                    }
                  />
                </label>

                <label>
                  Data final

                  <input
                    type="date"
                    min={draft.from || undefined}
                    value={draft.to}
                    onChange={event =>
                      updateFilter(
                        'to',
                        event.target.value
                      )
                    }
                  />
                </label>

              </div>

              <div className="receipt-filter-actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={clearFilters}
                >
                  Limpar
                </button>

                <button type="submit">
                  Aplicar filtros
                </button>
              </div>
            </details>
          </form>

          {error && (
            <p role="alert" className="campo-erro">
              {error}
            </p>
          )}

          <div className="receipt-list">

            {loading ? (
              <div className="receipt-empty" role="status">
                Carregando recebimentos...
              </div>
            ) : !error && payments.length === 0 ? (
              <div className="receipt-empty">
                <ReceiptText size={28} />

                <p>
                  Nenhum recebimento encontrado.
                </p>
              </div>
            ) : (
              <>
                <table className="receipt-table">
                  <thead>
                    <tr>
                      <th>Cliente</th>
                      <th>Data</th>
                      <th>Pagamento</th>
                      <th>Operador</th>
                      <th>Valor líquido</th>
                      <th>Ações</th>
                    </tr>
                  </thead>

                  <tbody>
                    {payments.map(item => (
                      <tr key={item.id}>

                        <td>
                          <strong>
                            {getClientNames(item)}
                          </strong>
                        </td>

                        <td>
                          {formatDateTime(
                            item.createdAt
                          )}
                        </td>

                        <td>
                          {paymentMethodLabel[
                            item.method
                          ]}
                        </td>

                        <td>
                          {item.actor?.name || '—'}
                        </td>

                        <td className="receipt-value">
                          <ReceiptAmount payment={item} />
                        </td>

                        <td>
                          <button
                            type="button"
                            className="secondary"
                            onClick={() =>
                              setSelected(item)
                            }
                          >
                            <Eye size={16} />
                            Detalhes
                          </button>
                        </td>

                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="receipt-mobile-list">
                  {payments.map(item => (
                    <article
                      key={item.id}
                      className="receipt-mobile-card"
                    >
                      <div className="receipt-mobile-header">
                        <strong>
                          {getClientNames(item)}
                        </strong>

                        <span className="receipt-value">
                          <ReceiptAmount payment={item} />
                        </span>
                      </div>

                      <div className="receipt-mobile-body">

                        <span>
                          {formatDateTime(
                            item.createdAt
                          )}
                        </span>

                        <span>
                          {paymentMethodLabel[
                            item.method
                          ]}
                        </span>

                      </div>

                      <div className="receipt-mobile-footer">
                        <small>
                          {item.actor?.name || '—'}
                        </small>

                        <button
                          type="button"
                          className="secondary"
                          onClick={() =>
                            setSelected(item)
                          }
                        >
                          <Eye size={16} />
                          Detalhes
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}

            <PaginacaoLista
              page={page}
              hasMore={hasMore}
              loading={loading}
              onPageChange={setPage}
            />
          </div>
        </>
      )}

      {selected && (
        <DetalhesRecebimento
          key={selected.id}
          row={selected}
          charges={charges}
          canRead={canRead}
          scoped={scoped}
          canReverse={canRead && canReverse && canReadCash && !pending}
          onReverse={target => { setReversalError(''); setSelected(null); setReversing(target); }}
          onClose={() => setSelected(null)}
        />
      )}
      {canReverse && user && (reversing || (resume && canResume)) && (
        <EstornarRecebimento
          payment={reversing}
          charges={charges}
          user={user}
          csrf={csrf}
          clientId={clientId}
          chargeId={chargeId}
          pending={pending}
          onPendingChange={setPending}
          onClose={closeReversal}
          onResult={reversalConfirmed}
          onRejected={message => {
            closeReversal();
            setReversalError(message);
            setReload(value => value + 1);
          }}
        />
      )}
    </section>
  );
}
