import React from 'react';

import {
  Banknote,
  QrCode,
  CreditCard,
} from 'lucide-react';

import StatusBadge from '../StatusBadge.jsx';

import {
  formatCurrency,
  formatDateTime,
  paymentMethodLabel,
} from '../../utils/financeiro.js';

const methodIcons = {
  CASH: Banknote,
  PIX: QrCode,
  DEBIT_CARD: CreditCard,
  CREDIT_CARD: CreditCard,
};

export default function ResumoCaixa({
  summary,
}) {
  if (!summary) return null;

  const {
    session,
    balances,
  } = summary;

  const closed = Boolean(session.closedAt);

  return (
    <section className="cash-summary">
      <div className="cash-section-header">
        <h2>{session.cashRegister.name}</h2>

        <StatusBadge
          status={!closed}
          label={closed ? 'Fechado' : 'Aberto'}
        />
      </div>

      <div className="cash-context">
        <div>
          <span>Operador</span>
          <strong>{session.operator.name}</strong>
        </div>

        <div>
          <span>Abertura</span>
          <strong>
            {formatDateTime(session.openedAt)}
          </strong>
        </div>

        <div>
          <span>Fundo de abertura</span>
          <strong>
            {formatCurrency(session.openingAmount)}
          </strong>
        </div>

        {closed && (
          <div>
            <span>Fechamento</span>
            <strong>
              {formatDateTime(session.closedAt)}
            </strong>
          </div>
        )}
      </div>

      <div className="cash-balance-grid">
        {balances.map(balance => {
          const Icon =
            methodIcons[balance.method] || Banknote;

          return (
            <div
              className="cash-balance-card"
              key={balance.method}
            >
              <div className="cash-balance-heading">
                <div className="cash-balance-icon">
                  <Icon size={21} />
                </div>

                <span>
                  {paymentMethodLabel[balance.method]}
                </span>
              </div>

              <small>Saldo esperado</small>

              <strong className="cash-balance-value">
                {formatCurrency(balance.expectedAmount)}
              </strong>

              <div className="cash-balance-details">
                <div>
                  <span>Entradas</span>

                  <strong className="cash-value-in">
                    {formatCurrency(balance.inflows)}
                  </strong>
                </div>

                <div>
                  <span>Saídas</span>

                  <strong className="cash-value-out">
                    {formatCurrency(balance.outflows)}
                  </strong>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {session.openingNote && (
        <p>
          <strong>Observação da abertura:</strong>{' '}
          {session.openingNote}
        </p>
      )}
    </section>
  );
}