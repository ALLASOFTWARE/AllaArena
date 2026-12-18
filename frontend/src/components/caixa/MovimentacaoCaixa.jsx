import React, {
  useRef,
  useState,
} from 'react';

import {
  ArrowDownCircle,
  ArrowUpCircle,
  X,
} from 'lucide-react';

import CampoInput from '../CampoInput.jsx';
import CampoTextarea from '../CampoTextarea.jsx';

import {
  moneyToDecimal,
} from '../../utils/financeiro.js';

export default function MovimentacaoCaixa({
  session,
  type,
  busy = false,
  onMovement,
  onCancel,
}) {
  const [amount, setAmount] = useState('');

  const [reason, setReason] = useState('');

  const [description, setDescription] =
    useState('');

  const [error, setError] = useState('');

  const operationKey = useRef(null);

  const supply = type === 'SUPPLY';

  const Icon = supply
    ? ArrowDownCircle
    : ArrowUpCircle;

  async function handleSubmit(event) {
    event.preventDefault();

    if (busy || !session || session.closedAt) {
      return;
    }

    setError('');

    let decimalAmount;

    try {
      decimalAmount = moneyToDecimal(amount, {
        allowZero: false,
      });
    } catch (error) {
      setError(error.message);
      return;
    }

    if (!reason.trim()) {
      setError('Informe o motivo da movimentação.');
      return;
    }

    if (!operationKey.current) {
      operationKey.current = crypto.randomUUID();
    }

    const success = await onMovement(
      session.id,
      {
        type,

        amount: decimalAmount,

        reason: reason.trim(),

        description: description.trim() || null,

        operationKey: operationKey.current,
      }
    );

    if (success) {
      operationKey.current = null;

      setAmount('');
      setReason('');
      setDescription('');
    }
  }

  if (
    !session ||
    session.closedAt ||
    !['SUPPLY', 'WITHDRAWAL'].includes(type)
  ) {
    return null;
  }

  return (
    <section className="cash-form-card">
      <div className="cash-section-header">
        <h2>
          {supply
            ? 'Suprimento de caixa'
            : 'Sangria de caixa'}
        </h2>

        <Icon
          size={25}
          className={
            supply
              ? 'cash-value-in'
              : 'cash-value-out'
          }
        />
      </div>

      <p className="cash-field-hint">
        {supply
          ? 'Adicione dinheiro ao caixa sem registrar uma receita.'
          : 'Retire dinheiro do caixa sem registrar uma despesa.'}
      </p>

      <form onSubmit={handleSubmit}>
        <CampoInput
          label="Valor (R$)"
          placeholder="0,00"
          inputMode="decimal"
          value={amount}
          onChange={event =>
            setAmount(event.target.value)
          }
          disabled={busy}
          required
        />

        <CampoInput
          label="Motivo"
          placeholder={
            supply
              ? 'Ex.: Reforço de troco'
              : 'Ex.: Retirada de numerário'
          }
          value={reason}
          onChange={event =>
            setReason(event.target.value)
          }
          maxLength={1000}
          required
          disabled={busy}
        />

        <CampoTextarea
          label="Descrição adicional (opcional)"
          value={description}
          onChange={event =>
            setDescription(event.target.value)
          }
          rows={3}
          maxLength={500}
          disabled={busy}
        />

        {error && (
          <p
            className="campo-erro"
            role="alert"
          >
            {error}
          </p>
        )}

        <div className="cash-form-actions">
          <button
            type="submit"
            disabled={busy}
          >
            <Icon size={18} />

            {busy
              ? 'Registrando...'
              : supply
                ? 'Registrar suprimento'
                : 'Registrar sangria'}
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