import React, { useEffect, useRef, useState } from 'react';
import { Wallet } from 'lucide-react';

import Modal from '../Modal.jsx';
import caixaService from '../../services/caixaService.js';
import contaPagarService from '../../services/contaPagarService.js';

import { hasPermission } from '../../utils/permissoes.js';

import {
  formatCurrency,
  paymentMethodLabel,
  todayCivil,
  financialError,
} from '../../utils/financeiro.js';

import {
  receiptCents,
  receiptDecimal,
} from './receiptReversalUtils.js';

function pendingKey(user) {
  return `alla-expense-payment:${user.arena.id}:${user.id}`;
}

export function readPendingExpensePayment(user) {
  try {
    const data = JSON.parse(
      sessionStorage.getItem(pendingKey(user)) || 'null'
    );

    return data?.operationKey && Array.isArray(data.allocations)
      ? data
      : null;
  } catch {
    return null;
  }
}

export default function PagarDespesa({
  payables,
  user,
  csrf,
  pending,
  onPendingChange,
  onClose,
  onSaved,
  onRejected,
}) {
  const [source, setSource] = useState('');
  const [method, setMethod] = useState('');
  const [paidDate, setPaidDate] = useState(todayCivil);
  const [note, setNote] = useState('');

  const [mode, setMode] = useState('FULL');
  const [amounts, setAmounts] = useState({});

  const [session, setSession] = useState(null);
  const [cashLoading, setCashLoading] = useState(false);
  const [cashError, setCashError] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submitting = useRef(false);

  const canReadCash =
    hasPermission(user, 'cash.read') ||
    hasPermission(user, 'cash.read.all');

  useEffect(() => {
    if (source !== 'CASH_SESSION' || pending || !canReadCash) {
      return;
    }

    let active = true;

    async function loadSession() {
      setCashLoading(true);
      setCashError('');
      setSession(null);

      try {
        let page = 1;

        while (active) {
          const result = await caixaService.listSessions({
            page,
            status: 'OPEN',
          });

          const found = result.sessions.find(
            item => item.operatorId === user.id
          );

          if (found) {
            if (active) setSession(found);
            break;
          }

          if (!result.hasMore) break;

          page++;
        }
      } catch (error) {
        if (active) {
          setCashError(financialError(
            error,
            'Não foi possível consultar o caixa.'
          ));
        }
      } finally {
        if (active) setCashLoading(false);
      }
    }

    loadSession();

    return () => {
      active = false;
    };
  }, [source, pending, canReadCash, user.id]);

  let allocations = [];
  let total = 0n;
  let allocationError = '';

  try {
    allocations = pending
      ? pending.allocations
      : payables.map(payable => {
          const maximum = receiptCents(
            payable.outstandingAmount
          );

          const value = mode === 'FULL'
            ? maximum
            : receiptCents(amounts[payable.id] || '0');

          if (value > maximum) {
            throw new Error(
              `Valor superior ao saldo de ${payable.description}.`
            );
          }

          return {
            payableId: payable.id,
            amount: receiptDecimal(value),
          };
        }).filter(item => receiptCents(item.amount) > 0n);

    total = allocations.reduce(
      (sum, item) => sum + receiptCents(item.amount),
      0n
    );

    receiptCents(receiptDecimal(total));
  } catch (error) {
    allocationError = error.message;
  }

  const valid = !allocationError && total > 0n && (
    Boolean(pending) ||
    (
      method && (
        (source === 'EXTERNAL' && paidDate) ||
        (
          source === 'CASH_SESSION' &&
          canReadCash &&
          session &&
          !cashLoading
        )
      )
    )
  );

  async function submit(event) {
    event.preventDefault();

    if (submitting.current || !valid) return;

    setError('');

    let operation = pending;

    if (!operation) {
      operation = {
        source,
        method,
        note: note.trim() || null,
        operationKey: crypto.randomUUID(),
        allocations,

        ...(source === 'CASH_SESSION'
          ? { sessionId: session.id }
          : { paidDate }),
      };

      try {
        sessionStorage.setItem(
          pendingKey(user),
          JSON.stringify(operation)
        );

        onPendingChange(operation);
      } catch {
        setError(
          'Não foi possível proteger a operação contra duplicidade.'
        );
        return;
      }
    }

    submitting.current = true;
    setBusy(true);

    try {
      await contaPagarService.pay(operation, csrf);
    } catch (error) {
      const definitive =
        error.status >= 400 &&
        error.status < 500 &&
        ![401, 403, 408, 429].includes(error.status);

      if (definitive) {
        sessionStorage.removeItem(pendingKey(user));
        onPendingChange(null);

        onRejected(financialError(
          error,
          'Pagamento recusado.'
        ));
      } else {
        setError(
          'Resultado não confirmado. Reenvie a mesma operação para evitar duplicidade.'
        );
      }

      submitting.current = false;
      setBusy(false);
      return;
    }

    sessionStorage.removeItem(pendingKey(user));
    onPendingChange(null);

    submitting.current = false;
    setBusy(false);

    onSaved();
  }

  return (
    <Modal
      title="Pagar despesas"
      onClose={onClose}
      busy={busy}
    >
      <form
        className="expense-modal-form"
        onSubmit={submit}
      >
        {pending ? (
          <p className="expense-history-notice">
            Pagamento com resultado não confirmado.
            Reenvie a mesma operação para verificar o resultado.
          </p>
        ) : (
          <fieldset disabled={busy}>
            <label>
              Origem do pagamento

              <select
                value={source}
                onChange={event => setSource(event.target.value)}
                required
              >
                <option value="">Selecione</option>

                {canReadCash && (
                  <option value="CASH_SESSION">
                    Pelo caixa
                  </option>
                )}

                <option value="EXTERNAL">
                  Pagamento externo
                </option>
              </select>
            </label>

            {source === 'CASH_SESSION' && (
              <p className="expense-history-notice">
                {cashLoading
                  ? 'Consultando caixa...'
                  : session
                    ? `Caixa aberto: ${session.cashRegister?.name || 'Seu caixa'}`
                    : cashError || 'Abra seu caixa antes de pagar.'}
              </p>
            )}

            {source === 'EXTERNAL' && (
              <label>
                Data do pagamento

                <input
                  type="date"
                  value={paidDate}
                  max={todayCivil()}
                  onChange={event => setPaidDate(event.target.value)}
                  required
                />
              </label>
            )}

            <label>
              Forma de pagamento

              <select
                value={method}
                onChange={event => setMethod(event.target.value)}
                required
              >
                <option value="">Selecione</option>

                {Object.entries(paymentMethodLabel).map(
                  ([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  )
                )}
              </select>
            </label>

            <div className="reversal-modes">
              <button
                type="button"
                className={mode === 'FULL' ? '' : 'secondary'}
                onClick={() => setMode('FULL')}
              >
                Integral
              </button>

              <button
                type="button"
                className={mode === 'PARTIAL' ? '' : 'secondary'}
                onClick={() => setMode('PARTIAL')}
              >
                Parcial
              </button>
            </div>

            {payables.map(payable => (
              <div
                key={payable.id}
                className="expense-payment-row"
              >
                <div>
                  <strong>{payable.description}</strong>

                  <small>
                    Saldo: {formatCurrency(
                      payable.outstandingAmount
                    )}
                  </small>
                </div>

                {mode === 'FULL' ? (
                  <strong>
                    {formatCurrency(payable.outstandingAmount)}
                  </strong>
                ) : (
                  <label>
                    Valor a pagar

                    <input
                      inputMode="decimal"
                      placeholder="0,00"
                      value={amounts[payable.id] || ''}
                      onChange={event => setAmounts(current => ({
                        ...current,
                        [payable.id]: event.target.value,
                      }))}
                    />
                  </label>
                )}
              </div>
            ))}

            <label>
              Observação (opcional)

              <textarea
                rows={2}
                value={note}
                maxLength={1000}
                onChange={event => setNote(event.target.value)}
              />
            </label>
          </fieldset>
        )}

        {(error || allocationError) && (
          <p className="campo-erro" role="alert">
            {error || allocationError}
          </p>
        )}

        <div className="receipt-total">
          <span>Total a pagar</span>
          <strong>{formatCurrency(receiptDecimal(total))}</strong>
        </div>

        <div className="financial-actions">
          <button
            type="button"
            className="secondary"
            onClick={onClose}
            disabled={busy}
          >
            {pending ? 'Fechar' : 'Cancelar'}
          </button>

          <button
            type="submit"
            disabled={busy || !valid}
          >
            <Wallet size={17} />

            {busy
              ? 'Processando...'
              : pending
                ? 'Reenviar pagamento'
                : 'Confirmar pagamento'}
          </button>
        </div>
      </form>
    </Modal>
  );
}