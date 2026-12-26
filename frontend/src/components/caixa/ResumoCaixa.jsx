import React from 'react';

import { Banknote } from 'lucide-react';

import StatusBadge from '../StatusBadge.jsx';

import {
  formatCurrency,
  formatDateTime,
  paymentMethodLabel,
} from '../../utils/financeiro.js';

import { paymentMethodIcons } from '../financeiro/FormasPagamento.jsx';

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
    <div className="cash-summary">
      <section className="cash-head">
        <div>
          <div className="cash-register-heading">
            <h2>{session.cashRegister.name}</h2>

            <StatusBadge
              status={closed ? 'INACTIVE' : 'PARTIAL'}
              label={closed ? 'Fechado' : 'Aberto'}
            />
          </div>

          <p>
            {session.operator.name}, aberto em {formatDateTime(session.openedAt)}
            {closed && `, fechado em ${formatDateTime(session.closedAt)}`}
          </p>

          {session.openingNote && (
            <p>Observação da abertura: {session.openingNote}</p>
          )}
        </div>

      </section>

      <h3>{closed ? 'Saldo no fechamento' : 'Quanto deve ter agora'}</h3>

      <div className="cash-balance-grid">
        {balances.map(balance => {
          const Icon = paymentMethodIcons[balance.method] || Banknote;

          return (
            <div
              className={`cash-balance-card${balance.method === 'CASH' ? ' main' : ''}`}
              key={balance.method}
            >
              <span className="cash-balance-heading">
                <Icon size={18} aria-hidden="true" />
                {paymentMethodLabel[balance.method]}
              </span>

              <strong className="cash-balance-value">
                {formatCurrency(balance.expectedAmount)}
              </strong>

              <span className="cash-balance-details">
                {balance.method === 'CASH' && <span>Fundo {formatCurrency(session.openingAmount)}</span>}
                <span>Entrou {formatCurrency(balance.inflows)}</span>
                <span>Saiu {formatCurrency(balance.outflows)}</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
