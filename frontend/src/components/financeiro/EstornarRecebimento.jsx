import React, { useEffect, useRef, useState } from 'react';
import { Undo2 } from 'lucide-react';
import Modal from '../Modal.jsx';
import caixaService from '../../services/caixaService.js';
import pagamentoService from '../../services/pagamentoService.js';
import { formatCurrency, paymentMethodLabel, financialError } from '../../utils/financeiro.js';
import {
  receiptCents, receiptDecimal, allocationLabel, reversalAllocations,
  reversalPendingKey,
} from './receiptReversalUtils.js';
import './estornoRecebimento.css';

export default function EstornarRecebimento({
  payment, charges = [], user, csrf, clientId, chargeId,
  pending, onPendingChange, onClose, onResult, onRejected,
}) {
  const [mode, setMode] = useState('full');
  const [amounts, setAmounts] = useState({});
  const [reason, setReason] = useState('');
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(!pending);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const busyRef = useRef(false);
  const items = (payment?.allocations || []).filter(a => a.netAmount != null && receiptCents(a.netAmount) > 0n);
  const available = items.reduce((sum, item) => sum + receiptCents(item.netAmount), 0n);

  useEffect(() => {
    if (pending) { setLoading(false); return; }
    let active = true;
    (async () => {
      setLoading(true);
      try {
        let page = 1;
        let more = true;
        let found = null;
        while (more && !found) {
          const result = await caixaService.listSessions({ page, status: 'OPEN' });
          found = result.sessions.find(s => s.operatorId === user.id) || null;
          more = result.hasMore;
          page += 1;
        }
        if (active) setSession(found);
      } catch (err) {
        if (active) setError(financialError(err, 'Não foi possível consultar o caixa.'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [user.id, pending]);

  let total = 0n;
  let valid = false;
  try {
    const allocations = pending?.data.allocations || reversalAllocations(items, mode, amounts);
    total = allocations.reduce((sum, item) => sum + receiptCents(item.amount), 0n);
    valid = total > 0n;
  } catch { /* Valores incompletos ainda não podem ser enviados. */ }

  async function submit(event) {
    event.preventDefault();
    if (busyRef.current) return;
    setError('');
    let operation = pending;
    if (!operation) {
      try {
        if (!session) throw new Error('Abra seu caixa antes de estornar.');
        const allocations = reversalAllocations(items, mode, amounts);
        operation = {
          paymentId: payment.id,
          clientId: clientId || null,
          chargeId: chargeId || null,
          data: {
            sessionId: session.id,
            reason: reason.trim() || 'Estorno de recebimento',
            operationKey: crypto.randomUUID(),
            allocations,
          },
        };
        // A operação é recuperável mesmo se a resposta da API se perder.
        sessionStorage.setItem(reversalPendingKey(user), JSON.stringify(operation));
        onPendingChange(operation);
      } catch (err) { setError(err.message || 'Confira os valores.'); return; }
    }
    busyRef.current = true;
    setBusy(true);
    try {
      await pagamentoService.reverse(operation.paymentId, operation.data, csrf);
    } catch (err) {
      const definitive = err.status >= 400 && err.status < 500 && ![401, 403, 408, 429].includes(err.status);
      if (definitive) {
        sessionStorage.removeItem(reversalPendingKey(user));
        onPendingChange(null);
        busyRef.current = false;
        setBusy(false);
        onRejected(financialError(err, 'Estorno recusado. Confira o caixa e os saldos.'));
        return;
      }
      setError('Resultado não confirmado. Reenvie a mesma operação para evitar duplicidade.');
      busyRef.current = false;
      setBusy(false);
      return;
    }
    sessionStorage.removeItem(reversalPendingKey(user));
    onPendingChange(null);
    busyRef.current = false;
    setBusy(false);
    onResult();
  }

  return (
    <Modal title="Estornar recebimento" className="financial-modal receipt-reversal-modal" busy={busy} onClose={onClose}>
      <form className="receipt-reversal-form" onSubmit={submit}>
        {error && <p className="financial-feedback error" role="alert">{error}</p>}
        {pending ? (
          <div className="reversal-warning" role="status">
            Há um estorno com resultado não confirmado. Reenvie a mesma operação para consultar o resultado.
          </div>
        ) : (
          <>
            <div className="receipt-total reversal-balance">
              <span>Disponível para estorno</span>
              <strong>{formatCurrency(receiptDecimal(available))}</strong>
              <small>{paymentMethodLabel[payment?.method] || '—'}</small>
            </div>
            <p className="reversal-session" role="status">
              {loading ? 'Consultando caixa...' : session
                ? `Caixa aberto: ${session.cashRegister?.name || 'Seu caixa'}`
                : 'Abra um caixa para registrar o estorno.'}
            </p>
            <p className="reversal-warning">O estorno retorna o valor à dívida do cliente e registra uma saída no caixa atual. O recebimento original permanece no histórico.</p>
            <div className="reversal-modes" role="group" aria-label="Tipo de estorno">
              <button type="button" className={mode === 'full' ? '' : 'secondary'} aria-pressed={mode === 'full'} onClick={() => setMode('full')}>Integral</button>
              <button type="button" className={mode === 'partial' ? '' : 'secondary'} aria-pressed={mode === 'partial'} onClick={() => setMode('partial')}>Parcial</button>
            </div>
            {items.map(item => (
              <div key={item.chargeId} className="reversal-allocation">
                <div><strong>{allocationLabel(item, charges)}</strong><small>Disponível: {formatCurrency(item.netAmount)}</small></div>
                {mode === 'full' ? <strong>{formatCurrency(item.netAmount)}</strong> :
                  <label>Valor a estornar (R$)
                    <input inputMode="decimal" placeholder="0,00" value={amounts[item.chargeId] || ''} onChange={e => setAmounts(old => ({ ...old, [item.chargeId]: e.target.value }))} />
                  </label>}
              </div>
            ))}
            <label className="reversal-reason">
              Justificativa (opcional)
              <textarea rows={2} maxLength={1000} placeholder="Se desejar, informe o motivo" value={reason} onChange={e => setReason(e.target.value)} />
            </label>
          </>
        )}
        <div className="reversal-total"><span>Total a estornar</span><strong>{formatCurrency(receiptDecimal(total))}</strong></div>
        <div className="receipt-footer reversal-actions">
          <button type="button" className="secondary" disabled={busy} onClick={onClose}>{pending ? 'Fechar' : 'Cancelar'}</button>
          <button type="submit" disabled={busy || !valid || (!pending && (loading || !session))}>
            <Undo2 size={17} />{busy ? 'Processando...' : pending ? 'Reenviar operação' : 'Confirmar estorno'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
