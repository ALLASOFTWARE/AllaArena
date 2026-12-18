import React, {
  useRef,
  useState,
} from 'react';

import {
  Wallet,
  X,
} from 'lucide-react';

import CampoInput from '../CampoInput.jsx';

import CampoTextarea from '../CampoTextarea.jsx';

import {
  moneyToDecimal,
} from '../../utils/financeiro.js';

export default function AberturaCaixa({
  register,
  userName,
  busy = false,
  onOpen,
  onCancel,
}) {
  const [amount, setAmount] = useState('0,00');

  const [note, setNote] = useState('');

  const [error, setError] = useState('');

  const openingKey = useRef(null);

  async function handleSubmit(event) {
    event.preventDefault();

    if (busy || !register) return;

    setError('');

    let openingAmount;

    try {
      openingAmount = moneyToDecimal(amount);
    } catch (error) {
      setError(error.message);
      return;
    }

    if (!openingKey.current) {
      openingKey.current = crypto.randomUUID();
    }

    const success = await onOpen({
      cashRegisterId: register.id,

      openingAmount,

      openingNote: note.trim() || null,

      openingKey: openingKey.current,
    });

    if (success) {
      openingKey.current = null;

      setAmount('0,00');
      setNote('');
    }
  }

  if (!register) {
    return null;
  }

  return (
    <section className="cash-form-card">
      <h2>Abertura de caixa</h2>

      <div className="cash-context">
        <div>
          <span>Caixa</span>
          <strong>{register.name}</strong>
        </div>

        <div>
          <span>Operador</span>
          <strong>{userName}</strong>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <CampoInput
          label="Fundo de abertura (R$)"
          inputMode="decimal"
          value={amount}
          onChange={event =>
            setAmount(event.target.value)
          }
          placeholder="0,00"
          required
          disabled={busy}
          error={error}
        />

        <p className="cash-field-hint">
          Informe o dinheiro disponível para troco
          no início do atendimento.
        </p>

        <CampoTextarea
          label="Observações (opcional)"
          value={note}
          onChange={event =>
            setNote(event.target.value)
          }
          rows={3}
          maxLength={1000}
          disabled={busy}
        />

        <div className="cash-form-actions">
          <button
            type="submit"
            disabled={busy}
          >
            <Wallet size={18} />

            {busy
              ? 'Abrindo caixa...'
              : 'Confirmar abertura'}
          </button>

          <button
            type="button"
            className="secondary"
            onClick={onCancel}
            disabled={busy}
          >
            <X size={17} />
            Cancelar
          </button>
        </div>
      </form>
    </section>
  );
}