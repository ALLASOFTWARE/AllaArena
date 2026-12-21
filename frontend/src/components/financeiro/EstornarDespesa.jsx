import React, { useEffect, useRef, useState } from 'react';
import { Undo2 } from 'lucide-react';

import Modal from '../Modal.jsx';
import caixaService from '../../services/caixaService.js';
import contaPagarService from '../../services/contaPagarService.js';

import { hasPermission } from '../../utils/permissoes.js';

import {
  formatCurrency,
  paymentMethodLabel,
  financialError,
} from '../../utils/financeiro.js';

import {
  receiptCents,
  receiptDecimal,
} from './receiptReversalUtils.js';

function pendingKey(user) {
  return `alla-expense-reversal:${user.arena.id}:${user.id}`;
}

export function readPendingExpenseReversal(user) {
  try {
    const pending = JSON.parse(
      sessionStorage.getItem(pendingKey(user)) || 'null'
    );

    return pending?.paymentId &&
      pending?.data?.operationKey &&
      Array.isArray(pending.data.allocations)
      ? pending
      : null;
  } catch {
    return null;
  }
}

export default function EstornarDespesa({
  payment,
  payableId,
  user,
  csrf,
  pending,
  onPendingChange,
  onClose,
  onSaved,
  onRejected,
}) {
  const [mode, setMode] = useState('FULL');
  const [amounts, setAmounts] = useState({});
  const [reason, setReason] = useState('');

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(false);
  const [cashError, setCashError] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submitting = useRef(false);

  const source = pending?.source || payment?.source;

  const method = pending?.method || payment?.method;

  const cashRequired = source === 'CASH_SESSION';

  const canReadCash =
    hasPermission(user, 'cash.read') ||
    hasPermission(user, 'cash.read.all');

  const items = (payment?.allocations || []).filter(
    item =>
      (!payableId || item.payableId === payableId) &&
      receiptCents(item.netAmount) > 0n
  );

  useEffect(() => {
    if (pending || !cashRequired || !canReadCash) return;

    let active = true;

    async function loadSession() {
      setLoading(true);
      setCashError('');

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
        if (active) setLoading(false);
      }
    }

    loadSession();

    return () => {
      active = false;
    };
  }, [pending, cashRequired, canReadCash, user.id]);

  let allocations = [];
  let total = 0n;
  let allocationError = '';

  try {
    allocations = pending
      ? pending.data.allocations
      : items.map(item => {
          const maximum = receiptCents(item.netAmount);

          const value = mode === 'FULL'
            ? maximum
            : receiptCents(amounts[item.payableId] || '0');

          if (value > maximum) {
            throw new Error(
              'O valor excede o saldo disponível para estorno.'
            );
          }

          return {
            payableId: item.payableId,
            amount: receiptDecimal(value),
          };
        }).filter(item => receiptCents(item.amount) > 0n);

    total = allocations.reduce(
      (sum, item) => sum + receiptCents(item.amount),
      0n
    );
  } catch (error) {
    allocationError = error.message;
  }

  const valid =
    !allocationError &&
    total > 0n &&
    (
      Boolean(pending) ||
      source === 'EXTERNAL' ||
      (
        cashRequired &&
        canReadCash &&
        !loading &&
        session
      )
    );

  function clearPending() {
    try {
      sessionStorage.removeItem(pendingKey(user));
      onPendingChange(null);
      return true;
    } catch {
      setError(
        'Não foi possível limpar a operação pendente. Reenvie a mesma operação.'
      );
      return false;
    }
  }

  async function submit(event) {
    event.preventDefault();

    if (submitting.current || !valid) return;

    setError('');

    let operation = pending;

    if (!operation) {
      operation = {
        paymentId: payment.id,
        source,
        method,

        data: {
          sessionId: cashRequired ? session.id : null,
          reason: reason.trim() || null,
          operationKey: crypto.randomUUID(),
          allocations,
        },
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
      await contaPagarService.reversePayment(
        operation.paymentId,
        operation.data,
        csrf
      );
    } catch (error) {
      const definitive =
        error.status >= 400 &&
        error.status < 500 &&
        ![401, 403, 408, 429].includes(error.status);

      if (definitive) {
        if (clearPending()) {
          onRejected(financialError(
            error,
            'Estorno recusado.'
          ));
        }
      } else {
        setError(
          'Resultado não confirmado. Reenvie a mesma operação.'
        );
      }

      submitting.current = false;
      setBusy(false);
      return;
    }

    submitting.current = false;
    setBusy(false);

    if (clearPending()) {
      onSaved();
    }
  }

  return (
    <Modal
      title="Estornar pagamento"
      busy={busy}
      onClose={onClose}
    >
      <form
        className="expense-modal-form"
        onSubmit={submit}
      >
        {pending ? (
          <p className="expense-history-notice">
            Existe um estorno com resultado não confirmado.
            Reenvie a mesma operação para evitar duplicidade.
          </p>
        ) : (
          <fieldset disabled={busy}>
            <div className="receipt-total">
              <span>Disponível para estorno</span>

              <strong>
                {formatCurrency(receiptDecimal(
                  items.reduce(
                    (sum, item) => sum + receiptCents(item.netAmount),
                    0n
                  )
                ))}
              </strong>

              <small>{paymentMethodLabel[method]}</small>
            </div>

            <p className="expense-history-notice">
              {cashRequired
                ? 'O estorno registrará uma entrada no caixa atual e reabrirá o saldo da despesa.'
                : 'O estorno reabrirá o saldo da despesa sem movimentar o caixa.'}
            </p>

            {cashRequired && (
              <p>
                {!canReadCash
                  ? 'Você não possui permissão para consultar caixas.'
                  : loading
                    ? 'Consultando caixa...'
                    : session
                      ? `Caixa aberto: ${session.cashRegister?.name || 'Seu caixa'}`
                      : cashError || 'Abra seu caixa antes de estornar.'}
              </p>
            )}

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

            {items.map(item => (
              <div
                key={item.payableId}
                className="expense-payment-row"
              >
                <div>
                  <strong>
                    {item.payable?.description || 'Despesa'}
                  </strong>

                  <small>
                    Disponível: {formatCurrency(item.netAmount)}
                  </small>
                </div>

                {mode === 'FULL' ? (
                  <strong>{formatCurrency(item.netAmount)}</strong>
                ) : (
                  <label>
                    Valor a estornar

                    <input
                      inputMode="decimal"
                      placeholder="0,00"
                      value={amounts[item.payableId] || ''}
                      onChange={event => setAmounts(current => ({
                        ...current,
                        [item.payableId]: event.target.value,
                      }))}
                    />
                  </label>
                )}
              </div>
            ))}

            <label>
              Justificativa (opcional)

              <textarea
                rows={2}
                value={reason}
                maxLength={1000}
                onChange={event => setReason(event.target.value)}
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
          <span>Total a estornar</span>

          <strong>
            {formatCurrency(receiptDecimal(total))}
          </strong>
        </div>

        <div className="financial-actions">
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={onClose}
          >
            {pending ? 'Fechar' : 'Cancelar'}
          </button>

          <button
            type="submit"
            disabled={busy || !valid}
          >
            <Undo2 size={17} />

            {busy
              ? 'Processando...'
              : pending
                ? 'Reenviar estorno'
                : 'Confirmar estorno'}
          </button>
        </div>
      </form>
    </Modal>
  );
}