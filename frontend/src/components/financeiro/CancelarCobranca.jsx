import React, {
  useRef,
  useState,
} from 'react';

import {
  AlertTriangle,
  X,
} from 'lucide-react';

import CampoTextarea from '../CampoTextarea.jsx';

import {
  formatCurrency,
} from '../../utils/financeiro.js';

export default function CancelarCobranca({
  charge,
  busy = false,
  onConfirm,
  onCancel,
}) {
  const [reason, setReason] = useState('');

  const [error, setError] = useState('');

  const cancelKey = useRef(null);

  if (!charge) return null;

  async function handleSubmit(event) {
    event.preventDefault();

    if (busy) return;

    if (!reason.trim()) {
      setError('Informe o motivo do cancelamento.');
      return;
    }

    setError('');

    if (!cancelKey.current) {
      cancelKey.current = crypto.randomUUID();
    }

    const success = await onConfirm(
      charge.id,
      {
        cancelKey: cancelKey.current,

        cancelReason: reason.trim(),
      }
    );

    if (success) {
      cancelKey.current = null;
    }
  }

  return (
    <section className="financial-form-card cancellation-card">
      <div className="financial-section-header">
        <h2>Cancelar cobrança</h2>

        <AlertTriangle size={22} />
      </div>

      <div className="financial-context">
        <div>
          <span>Cliente</span>

          <strong>
            {charge.client?.name || '—'}
          </strong>
        </div>

        <div>
          <span>Descrição</span>

          <strong>{charge.description}</strong>
        </div>

        <div>
          <span>Valor original</span>

          <strong>
            {formatCurrency(charge.amount)}
          </strong>
        </div>
      </div>

      <p>
        O registro será mantido no histórico financeiro,
        mas deixará de compor o saldo devedor.
      </p>

      <form onSubmit={handleSubmit}>
        <CampoTextarea
          label="Motivo do cancelamento"
          value={reason}
          onChange={event =>
            setReason(event.target.value)
          }
          maxLength={1000}
          required
          rows={4}
          disabled={busy}
          error={error}
        />

        <div className="financial-actions">
          <button
            type="submit"
            className="financial-danger-button"
            disabled={busy}
          >
            {busy
              ? 'Cancelando...'
              : 'Confirmar cancelamento'}
          </button>

          <button
            type="button"
            className="secondary"
            onClick={onCancel}
            disabled={busy}
          >
            <X size={17} />
            Voltar
          </button>
        </div>
      </form>
    </section>
  );
}