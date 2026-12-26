import React from 'react';
import { Banknote, CreditCard, QrCode } from 'lucide-react';

import { paymentMethodLabel } from '../../utils/financeiro.js';

export const paymentMethodIcons = {
  CASH: Banknote,
  PIX: QrCode,
  DEBIT_CARD: CreditCard,
  CREDIT_CARD: CreditCard,
};

// Opções visíveis de uma vez, como no fechamento da comanda.
export function EscolhaOpcoes({ label, options, value, onChange, disabled = false }) {
  return (
    <div className="bill-choice" role="group" aria-label={label}>
      <span className="bill-choice-label" aria-hidden="true">{label}</span>
      <div>
        {options.map(({ value: option, label: text, icon: Icon }) => (
          <button
            type="button"
            key={option}
            aria-pressed={value === option}
            disabled={disabled}
            onClick={() => onChange(option)}
          >
            {Icon && <Icon size={18} aria-hidden="true" />}
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

const methodOptions = Object.entries(paymentMethodLabel).map(
  ([value, label]) => ({ value, label, icon: paymentMethodIcons[value] })
);

export default function FormasPagamento(props) {
  return <EscolhaOpcoes label="Forma de pagamento" options={methodOptions} {...props} />;
}
