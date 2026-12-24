import React from 'react';

import PaginacaoLista from '../PaginacaoLista.jsx';

import {
  formatCurrency,
  formatDateTime,
  paymentMethodLabel,
  cashMovementLabel,
} from '../../utils/financeiro.js';

const outgoingTypes = new Set([
  'PAYMENT',
  'WITHDRAWAL',
  'REFUND',
  'REVERSAL_OUT',
]);

export default function ExtratoCaixa({
  movements = [],
  page = 1,
  hasMore = false,
  loading = false,
  onPageChange,
}) {
  return (
    <section className="cash-statement">
      <div className="cash-section-header">
        <h2>Movimentações do caixa</h2>
      </div>

      {loading ? (
        <p>Carregando movimentações...</p>
      ) : movements.length === 0 ? (
        <p className="cash-empty">
          Nenhuma movimentação registrada.
        </p>
      ) : (
        <div className="cash-table-wrapper">
          <table className="cash-table">
            <thead>
              <tr>
                <th>Data e hora</th>
                <th>Movimentação</th>
                <th>Descrição</th>
                <th>Pagamento</th>
                <th>Operador</th>
                <th>Valor</th>
              </tr>
            </thead>

            <tbody>
              {movements.map(movement => {
                const outgoing = outgoingTypes.has(
                  movement.type
                );

                return (
                  <tr key={movement.id}>
                    <td data-label="Data e hora">
                      {formatDateTime(
                        movement.createdAt
                      )}
                    </td>

                    <td data-label="Movimentação">
                      {cashMovementLabel[
                        movement.type
                      ] || movement.type}
                    </td>

                    <td data-label="Descrição">
                      {movement.description ||
                        movement.reason ||
                        '—'}

                      {movement.reason &&
                        movement.description &&
                        movement.reason !== movement.description && (
                          <small className="cash-table-note">
                            {movement.reason}
                          </small>
                        )}
                    </td>

                    <td data-label="Pagamento">
                      {paymentMethodLabel[
                        movement.method
                      ]}
                    </td>

                    <td data-label="Operador">
                      {movement.actor?.name || '—'}
                    </td>

                    <td data-label="Valor">
                      <strong
                        className={
                          outgoing
                            ? 'cash-value-out'
                            : 'cash-value-in'
                        }
                      >
                        {outgoing ? '− ' : '+ '}

                        {formatCurrency(
                          movement.amount
                        )}
                      </strong>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {onPageChange && (
        <PaginacaoLista
          page={page}
          hasMore={hasMore}
          loading={loading}
          onPageChange={onPageChange}
        />
      )}
    </section>
  );
}