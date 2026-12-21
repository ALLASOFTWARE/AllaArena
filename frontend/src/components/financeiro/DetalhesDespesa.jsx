import React, { useEffect, useRef, useState } from 'react';
import { Pencil, XCircle } from 'lucide-react';

import Modal from '../Modal.jsx';
import contaPagarService from '../../services/contaPagarService.js';

import { hasPermission } from '../../utils/permissoes.js';

import {
  formatCurrency,
  formatDateOnly,
  financialError,
} from '../../utils/financeiro.js';

export default function DetalhesDespesa({
  id,
  user,
  csrf,
  onClose,
  onEdit,
  onChanged,
  onHistory,
}) {
  const [payable, setPayable] = useState(null);
  const [hasHistory, setHasHistory] = useState(true);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');

  const cancelKey = useRef(null);
  const submitting = useRef(false);

  useEffect(() => {
    let active = true;

    Promise.all([
      contaPagarService.get(id),
      contaPagarService.listPayments({
        payableId: id,
        page: 1,
      }),
    ])
      .then(([detail, history]) => {
        if (!active) return;

        setPayable(detail.payable);
        setHasHistory(history.payments.length > 0);
      })
      .catch(error => {
        if (active) {
          setError(financialError(
            error,
            'Não foi possível consultar a despesa.'
          ));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const editable = payable?.status === 'ACTIVE'
    && !hasHistory
    && !payable.occurrenceId;

  const canEdit = editable
    && hasPermission(user, 'payables.update');

  const canCancel = editable
    && hasPermission(user, 'payables.cancel');

  async function cancel(event) {
    event.preventDefault();

    if (!canCancel || submitting.current) return;

    if (!cancelKey.current) {
      cancelKey.current = crypto.randomUUID();
    }

    submitting.current = true;
    setBusy(true);
    setError('');

    try {
      await contaPagarService.cancel(id, {
        cancelKey: cancelKey.current,
        cancelReason: reason.trim() || null,
      }, csrf);

      onChanged();
    } catch (error) {
      setError(financialError(
        error,
        'Não foi possível cancelar a despesa.'
      ));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const fields = payable ? [
    ['Descrição', payable.description],
    ['Categoria', payable.category?.name],
    ['Favorecido', payable.beneficiary],
    ['Competência', formatDateOnly(payable.competenceDate)],
    ['Vencimento', payable.dueDate
      ? formatDateOnly(payable.dueDate)
      : '—'],
    ['Valor original', formatCurrency(payable.amount)],
    ['Pago', formatCurrency(payable.paidAmount)],
    ['Saldo', formatCurrency(payable.outstandingAmount)],
    ['Registrado por', payable.creator?.name],
  ] : [];

  return (
    <Modal
      title="Detalhes da despesa"
      onClose={onClose}
      busy={busy}
    >
      {loading && <p>Carregando...</p>}

      {error && (
        <p className="campo-erro" role="alert">
          {error}
        </p>
      )}

      {payable && (
        <>
          <div className="receipt-info">
            {fields.map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value || '—'}</strong>
              </div>
            ))}
          </div>

          {payable.status === 'CANCELED' && (
            <p className="financial-feedback error">
              Despesa cancelada.
            </p>
          )}

          {hasHistory && (
            <p className="expense-history-notice">
              Esta despesa possui histórico de pagamentos.
              A edição e o cancelamento estão indisponíveis.
            </p>
          )}

          {confirming ? (
            <form
              className="expense-modal-form"
              onSubmit={cancel}
            >
              <p>
                Confirma o cancelamento desta despesa?
              </p>

              <label>
                Justificativa (opcional)

                <textarea
                  value={reason}
                  onChange={event => setReason(event.target.value)}
                  maxLength={1000}
                  disabled={busy}
                />
              </label>

              <div className="financial-actions">
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => setConfirming(false)}
                >
                  Voltar
                </button>

                <button
                  type="submit"
                  className="expense-danger-button"
                  disabled={busy}
                >
                  {busy ? 'Cancelando...' : 'Confirmar cancelamento'}
                </button>
              </div>
            </form>
          ) : (
            <div className="financial-actions">
              {canEdit && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => onEdit(payable)}
                >
                  <Pencil size={17} />
                  Editar
                </button>
              )}

              {canCancel && (
                <button
                  type="button"
                  className="expense-danger-button"
                  onClick={() => setConfirming(true)}
                >
                  <XCircle size={17} />
                  Cancelar despesa
                </button>
              )}

              {hasHistory && (
                <button
                    type="button"
                    className="secondary"
                    onClick={() => onHistory(payable)}
                >
                    Histórico de pagamentos
                </button>
                )}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}