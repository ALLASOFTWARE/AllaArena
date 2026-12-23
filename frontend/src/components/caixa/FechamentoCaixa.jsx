import React, {
  useRef,
  useState,
} from 'react';

import {
  Lock,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';

import CampoInput from '../CampoInput.jsx';
import CampoTextarea from '../CampoTextarea.jsx';

import {
  moneyToDecimal,
  formatCurrency,
  formatDateTime,
  paymentMethodLabel,
} from '../../utils/financeiro.js';

// Conversões monetárias exatas.

function toCents(value) {
  return BigInt(
    moneyToDecimal(String(value), {
      allowNegative: true,
    }).replace('.', '')
  );
}

function fromCents(value) {
  const negative = value < 0n;

  const absolute = negative
    ? -value
    : value;

  return (
    `${negative ? '-' : ''}` +
    `${absolute / 100n}.` +
    String(absolute % 100n).padStart(2, '0')
  );
}

// Componente de fechamento.

export default function FechamentoCaixa({
  summary,
  busy = false,
  onCloseSession,
  onCancel,
}) {
  const [counts, setCounts] = useState({});

  const [note, setNote] = useState('');
  const [confirmedDifference,setConfirmedDifference] = useState(false);

  const [error, setError] = useState('');

  const closingKey = useRef(null);

  if (!summary || summary.session.closedAt) {
    return null;
  }

  const {
    session,
    balances,
  } = summary;

  function changeCount(method, value) {
    setConfirmedDifference(false);
    setCounts(previous => ({
      ...previous,
      [method]: value,
    }));
  }

  // Calcula as diferenças antes de enviar ao servidor.

  const conference = balances.map(balance => {
    const value = counts[balance.method] ?? '';

    try {
      const countedAmount = moneyToDecimal(
        value,
        {
          allowNegative:
            balance.method !== 'CASH',
        }
      );

      const difference =
        toCents(countedAmount) -
        toCents(balance.expectedAmount);

      return {
        ...balance,
        countedAmount,
        difference,
        valid: true,
      };
    } catch {
      return {
        ...balance,
        countedAmount: '',
        difference: null,
        valid: false,
      };
    }
  });

  const complete = conference.every(
    item => item.valid
  );

  const hasDifference = conference.some(
    item =>
      item.valid &&
      item.difference !== 0n
  );

  const totalDifference = conference.reduce(
    (sum, item) =>
      sum + (item.difference ?? 0n),
    0n
  );

  async function handleSubmit(event) {
    event.preventDefault();

    if (busy) return;

    setError('');

    if (!complete) {
      setError(
        'Informe valores válidos para todas as formas de pagamento.'
      );

      return;
    }

    if (hasDifference && !confirmedDifference) {
      setError(
        'Confirme que conferiu as diferenças do caixa.'
      );

      return;
    }

    if (!closingKey.current) {
      closingKey.current = crypto.randomUUID();
    }

    const success = await onCloseSession(
      session.id,
      {
        closingKey: closingKey.current,

        closingNote: note.trim() || null,

        counts: conference.map(item => ({
          method: item.method,

          countedAmount: item.countedAmount,
        })),
      }
    );

    if (success) {
      closingKey.current = null;

      setCounts({});
      setNote('');
      setConfirmedDifference(false);
    }
  }

  return (
    <section className="cash-form-card">
      <div className="cash-section-header">
        <h2>Fechamento de caixa</h2>

        <Lock size={22} />
      </div>

      <div className="cash-context">
        <div>
          <span>Caixa</span>

          <strong>
            {session.cashRegister.name}
          </strong>
        </div>

        <div>
          <span>Operador</span>

          <strong>
            {session.operator.name}
          </strong>
        </div>

        <div>
          <span>Abertura</span>

          <strong>
            {formatDateTime(session.openedAt)}
          </strong>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="cash-conference-grid">
          {conference.map(item => (
            <div
              className="cash-conference-card"
              key={item.method}
            >
              <h3>
                {paymentMethodLabel[item.method]}
              </h3>

              <div className="cash-expected">
                <span>Valor esperado</span>

                <strong>
                  {formatCurrency(
                    item.expectedAmount
                  )}
                </strong>
              </div>

              <CampoInput
                label="Valor conferido (R$)"
                inputMode="decimal"
                placeholder="0,00"
                value={counts[item.method] ?? ''}
                onChange={event =>
                  changeCount(
                    item.method,
                    event.target.value
                  )
                }
                disabled={busy}
                required
              />

              <div className="cash-conference-difference">
                <span>Diferença</span>

                <strong
                  className={
                    !item.valid
                      ? ''
                      : item.difference === 0n
                        ? 'cash-value-in'
                        : 'cash-value-out'
                  }
                >
                  {item.valid
                    ? formatCurrency(
                        fromCents(item.difference)
                      )
                    : '—'}
                </strong>
              </div>
            </div>
          ))}
        </div>

        {complete && (
          <div
            className={
              `cash-conference-feedback ${
                hasDifference
                  ? 'has-difference'
                  : 'no-difference'
              }`
            }
          >
            {hasDifference ? (
              <AlertTriangle size={23} />
            ) : (
              <CheckCircle2 size={23} />
            )}

            <div>
              <strong>
                {hasDifference
                  ? 'Diferença identificada'
                  : 'Caixa conferido sem divergências'}
              </strong>

              <p>
                Diferença líquida:{' '}

                {formatCurrency(
                  fromCents(totalDifference)
                )}
              </p>
            </div>
          </div>
        )}

        <CampoTextarea
          label={
            hasDifference
              ? 'Justificativa da diferença (opcional)'
              : 'Observações (opcional)'
          }
          value={note}
          onChange={event =>
            setNote(event.target.value)
          }
          rows={4}
          maxLength={1000}
          disabled={busy}
        />

        {hasDifference && <label style={{display:'flex',gap:8,alignItems:'flex-start',margin:'12px 0',lineHeight:1.4}}><input type="checkbox" checked={confirmedDifference} onChange={e=>setConfirmedDifference(e.target.checked)} disabled={busy} style={{flexShrink:0,marginTop:3,width:'auto'}}/> Confirmei os valores e quero fechar o caixa com a divergência registrada.</label>}

        {error && (
          <p
            className="campo-erro"
            role="alert"
          >
            {error}
          </p>
        )}

        <p className="cash-field-hint">
          Após o fechamento, não será possível
          registrar novas movimentações nesta sessão.
        </p>

        <div className="cash-form-actions">
          <button
            type="submit"
            disabled={busy || !complete || (hasDifference && !confirmedDifference)}
          >
            <Lock size={17} />

            {busy
              ? 'Fechando caixa...'
              : 'Confirmar fechamento'}
          </button>

          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={onCancel}
          >
            <X size={17} />
            Cancelar
          </button>
        </div>
      </form>
    </section>
  );
}

// Consulta de um fechamento já realizado.

export function ConferenciaCaixa({
  closing,
}) {
  if (!closing) return null;

  const {
    session,
    counts,
  } = closing;

  return (
    <section className="cash-closing-history">
      <div className="cash-section-header">
        <h2>Conferência de fechamento</h2>

        <Lock size={21} />
      </div>

      <div className="cash-context">
        <div>
          <span>Fechado por</span>

          <strong>
            {session.closedBy?.name || '—'}
          </strong>
        </div>

        <div>
          <span>Data e hora</span>

          <strong>
            {formatDateTime(session.closedAt)}
          </strong>
        </div>
      </div>

      <div className="cash-table-wrapper">
        <table className="cash-table">
          <thead>
            <tr>
              <th>Forma de pagamento</th>
              <th>Esperado</th>
              <th>Conferido</th>
              <th>Diferença</th>
            </tr>
          </thead>

          <tbody>
            {counts.map(count => (
              <tr key={count.method}>
                <td>
                  {paymentMethodLabel[count.method]}
                </td>

                <td>
                  {formatCurrency(count.expectedAmount)}
                </td>

                <td>
                  {formatCurrency(count.countedAmount)}
                </td>

                <td>
                  <strong
                    className={
                      toCents(count.difference) === 0n
                        ? 'cash-value-in'
                        : 'cash-value-out'
                    }
                  >
                    {formatCurrency(count.difference)}
                  </strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {session.closingNote && (
        <p>
          <strong>Observações:</strong>{' '}
          {session.closingNote}
        </p>
      )}
    </section>
  );
}