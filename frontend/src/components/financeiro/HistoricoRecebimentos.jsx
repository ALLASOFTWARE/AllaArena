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

import pagamentoService from '../../services/pagamentoService.js';

import {
  formatCurrency,
  formatDateTime,
  paymentMethodLabel,
  financialError,
} from '../../utils/financeiro.js';

import './historicoRecebimentos.css';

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

// Detalhes reutilizáveis do recebimento.

function DetalhesRecebimento({
  payment,
  charges,
  onClose,
}) {
  return (
    <ModalFinanceiro
      label="Detalhes do recebimento"
      onClose={onClose}
    >
      <div className="receipt-details">

        <div className="receipt-total">
          <span>Valor recebido</span>

          <strong>
            {formatCurrency(payment.amount)}
          </strong>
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

                <strong>
                  {formatCurrency(item.amount)}
                </strong>
              </div>
            );
          })}
        </div>

        {payment.note && (
          <div className="receipt-observation">
            <span>Observação</span>

            <p>{payment.note}</p>
          </div>
        )}

        <small className="receipt-identifier">
          Identificador: {payment.id}
        </small>

        <div className="receipt-footer">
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
      {payment && (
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
            onClick={() => setSelected(payment)}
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
                      <th>Valor</th>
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
                          {formatCurrency(item.amount)}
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

                        <strong className="receipt-value">
                          {formatCurrency(item.amount)}
                        </strong>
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
          payment={selected}
          charges={charges}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}