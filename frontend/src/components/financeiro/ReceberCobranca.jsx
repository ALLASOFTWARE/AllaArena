import React, {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  Wallet,
  AlertTriangle,
} from 'lucide-react';

import caixaService from '../../services/caixaService.js';
import pagamentoService from '../../services/pagamentoService.js';

import CampoInput from '../CampoInput.jsx';
import CampoSelect from '../CampoSelect.jsx';

import {
  moneyToDecimal,
  formatCurrency,
  paymentMethodLabel,
  financialError,
} from '../../utils/financeiro.js';

// Operações monetárias em centavos.

function cents(value) {
  const [whole, fraction] =
    moneyToDecimal(value).split('.');

  return (
    BigInt(whole) * 100n +
    BigInt(fraction)
  );
}

function decimal(value) {
  return (
    `${value / 100n}.` +
    String(value % 100n).padStart(2, '0')
  );
}

function chargeTotal(charges) {
  return charges.reduce(
    (sum, charge) =>
      sum + cents(charge.outstandingAmount),
    0n
  );
}

// Recuperação de recebimentos incertos.

function pendingKey(user) {
  return (
    `alla-payment-pending:` +
    `${user.arena.id}:${user.id}`
  );
}

export function readPendingPayment(user) {
  try {
    return JSON.parse(
      sessionStorage.getItem(
        pendingKey(user)
      ) || 'null'
    );
  } catch {
    return null;
  }
}

// Distribuição pelas cobranças selecionadas.

function distributeSelected(charges, value) {
  const requested = cents(value);

  if (requested <= 0n) {
    throw new Error(
      'Informe um valor maior que zero.'
    );
  }

  if (requested > chargeTotal(charges)) {
    throw new Error(
      'O valor excede o saldo das cobranças.'
    );
  }

  const ordered = [...charges].sort((a, b) =>
    String(a.competenceDate || '')
      .localeCompare(String(b.competenceDate || '')) ||

    String(a.createdAt || '')
      .localeCompare(String(b.createdAt || '')) ||

    a.id.localeCompare(b.id)
  );

  let remaining = requested;

  const allocations = [];

  for (const charge of ordered) {
    if (remaining === 0n) break;

    const outstanding = cents(
      charge.outstandingAmount
    );

    const allocated =
      remaining < outstanding
        ? remaining
        : outstanding;

    if (allocated <= 0n) continue;

    allocations.push({
      chargeId: charge.id,

      amount: decimal(allocated),
    });

    remaining -= allocated;
  }

  if (remaining !== 0n) {
    throw new Error(
      'Não foi possível distribuir o recebimento.'
    );
  }

  return allocations;
}

// Saldo disponível na ficha do cliente.

function getAvailable(summary, scope) {
  if (!summary) return '0.00';

  if (scope === 'MONTHLY') {
    return summary.monthlyOutstandingAmount ?? '0.00';
  }

  if (scope === 'ALL') {
    return summary.outstandingAmount ?? '0.00';
  }

  return summary.nonMonthlyOutstandingAmount ?? '0.00';
}

function calculatePayment(available, amount, method, tendered, mode) {
  const balance = cents(available);
  let total = null;
  let remaining = null;
  let delivered = null;
  let change = null;
  let amountError = '';
  let cashError = '';

  if (String(amount).trim()) {
    try {
      total = cents(amount);
      if (total <= 0n) {
        amountError = 'Informe um valor maior que zero.';
      } else if (total > balance) {
        amountError = 'O valor excede o saldo disponível.';
      } else if (mode === 'PARTIAL' && total === balance) {
        amountError = 'Para quitar o saldo, selecione Pagamento integral.';
      } else {
        remaining = balance - total;
      }
    } catch {
      amountError = 'Informe um valor monetário válido.';
    }
  }

  const amountValid = remaining !== null && !amountError;

  if (amountValid) {
    if (method !== 'CASH') {
      delivered = total;
      change = 0n;
    } else {
      const cashValue = tendered ?? amount;
      if (String(cashValue).trim()) {
        try {
          delivered = cents(cashValue);
          if (delivered < total) {
            cashError = 'O valor entregue deve cobrir o pagamento informado.';
          } else {
            change = delivered - total;
          }
        } catch {
          cashError = 'Informe um valor monetário válido.';
        }
      }
    }
  }

  return {
    total,
    remaining,
    delivered,
    change,
    amountError,
    cashError,
    valid: amountValid && change !== null && !cashError,
  };
}

export default function ReceberCobranca({
  charges = [],
  client = null,
  summary = null,
  user,
  csrf,
  canReadCash,
  onClose,
  onResult,
}) {
  const clientMode = Boolean(client?.id);

  const initialScope =
    clientMode &&
    cents(
      summary?.nonMonthlyOutstandingAmount ||
        '0'
    ) === 0n

      ? 'MONTHLY'
      : 'NON_MONTHLY';

  const [scope, setScope] =
    useState(initialScope);

  const [pending, setPending] =
    useState(() => readPendingPayment(user));

  const [paymentMode, setPaymentMode] =
    useState('FULL');

  const [partialAmount, setPartialAmount] =
    useState('');

  const [note, setNote] = useState('');

  const [method, setMethod] =
    useState('CASH');

  const [tendered, setTendered] =
    useState(null);

  const [session, setSession] =
    useState(null);

  const [loading, setLoading] =
    useState(canReadCash);

  const [busy, setBusy] =
    useState(false);

  const [confirmed, setConfirmed] =
    useState(false);

  const [preview, setPreview] =
    useState(null);

  const busyRef = useRef(false);

  const [error, setError] =
    useState('');

  const clientIds = new Set(
    charges.map(
      charge =>
        charge.clientId ||
        charge.client?.id
    )
  );

  const validSelection = clientMode || (
    charges.length > 0 &&
    clientIds.size === 1 &&
    !clientIds.has(null) &&
    !clientIds.has(undefined)
  );

  const selectedClientId =
    client?.id ||
    charges[0]?.clientId ||
    charges[0]?.client?.id;

  const clientName =
    client?.name ||
    charges[0]?.client?.name ||
    'Cliente';

  const availableAmount = clientMode
    ? getAvailable(summary, scope)
    : decimal(chargeTotal(charges));

  const amount = paymentMode === 'FULL'
    ? availableAmount
    : partialAmount;

  const calculation = calculatePayment(
    availableAmount,
    amount,
    method,
    tendered,
    paymentMode
  );

  // Localiza o caixa aberto do operador.

  useEffect(() => {
    let active = true;

    setSession(null);

    if (!canReadCash) {
      setLoading(false);
      return;
    }

    setLoading(true);

    async function findSession() {
      try {
        let page = 1;
        let found = null;
        let more = true;

        while (more && !found && active) {
          const result =
            await caixaService.listSessions({
              page,
              status: 'OPEN',
            });

          found =
            result.sessions.find(
              item =>
                item.operatorId === user.id
            ) || null;

          more = result.hasMore;

          page += 1;
        }

        if (active) {
          setSession(found);
        }
      } catch (err) {
        if (active) {
          setError(
            financialError(
              err,
              'Não foi possível consultar o caixa.'
            )
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    findSession();

    return () => {
      active = false;
    };
  }, [
    user.id,
    user.arena.id,
    canReadCash,
  ]);

  function changeScope(value) {
    setScope(value);
    setPaymentMode('FULL');
    setPartialAmount('');
    setTendered(null);
    setPreview(null);
    setError('');
  }

  function changeMode(value) {
    setPaymentMode(value);
    setTendered(null);
    setPreview(null);
    setError('');
  }

  function changeAmount(value) {
    setPartialAmount(value);
    setTendered(null);
    setPreview(null);
    setError('');
  }

  function changeMethod(value) {
    setMethod(value);
    setTendered(null);
    setError('');
  }

  // Confirmação do recebimento.

  async function submit(event) {
    event.preventDefault();

    if (busyRef.current || confirmed) return;

    busyRef.current = true;
    setBusy(true);
    setError('');

    let data =
      readPendingPayment(user) ||
      pending;

    let submitted = false;
    let confirmedPayment = null;
    let rejected = false;

    try {
      if (!data) {
        if (!session) {
          throw new Error(
            'Abra seu caixa antes de receber.'
          );
        }

        if (!validSelection || !selectedClientId) {
          throw new Error(
            'Selecione cobranças do mesmo cliente.'
          );
        }

        if (!calculation.valid) {
          throw new Error(
            calculation.amountError ||
            calculation.cashError ||
            'Confira os valores do pagamento.'
          );
        }

        const normalized = decimal(calculation.total);
        const amountCents = calculation.total;
        const delivered = calculation.delivered;

        let allocations;

        // Na ficha individual, o backend calcula
        // a distribuição de todas as dívidas elegíveis.

        if (clientMode) {
          if (
            !preview ||
            preview.amount !== normalized ||
            preview.scope !== scope ||
            preview.client.id !== selectedClientId
          ) {
            const result =
              await pagamentoService.preview(
                {
                  clientId: selectedClientId,
                  scope,
                  amount: normalized,
                },
                csrf
              );

            setPreview(result.preview);

            // Exibe a prévia antes de confirmar.
            return;
          }

          allocations = preview.allocations;
        } else {
          // Na lista de cobranças, distribui somente
          // entre as cobranças selecionadas.

          allocations = distributeSelected(
            charges,
            normalized
          );
        }

        data = {
          sessionId: session.id,

          method,

          amount: normalized,

          tenderedAmount:
            decimal(delivered),

          changeAmount:
            decimal(delivered - amountCents),

          note: note.trim() || null,

          operationKey:
            crypto.randomUUID(),

          allocations,
        };

        // Salva a operação antes do envio.
        // Um reenvio deve utilizar exatamente
        // os mesmos dados e a mesma chave.

        sessionStorage.setItem(
          pendingKey(user),
          JSON.stringify(data)
        );

        setPending(data);
      }

      submitted = true;

      const result =
        await pagamentoService.receive(
          data,
          csrf
        );

      if (!result?.payment?.id) {
        throw new Error('Resposta do recebimento sem identificação.');
      }
      confirmedPayment = result.payment;
    } catch (err) {
      if (!submitted) {
        setError(
          err.detail ||
          err.message ||
          'Confira os dados do recebimento.'
        );

        return;
      }

      // Somente recusas operacionais conhecidas
      // permitem descartar a operação pendente.

      const definitiveErrors = [
        'Cobrança não encontrada',
        'Cobrança cancelada',
        'Cobrança sem cliente cadastrado',
        'Valor excede saldo da cobrança',
        'Selecione cobranças do mesmo cliente',
        'Cliente do pagamento não corresponde às cobranças',
        'Caixa aberto não encontrado',
        'Assinatura vigente necessária',
      ];

      const message =
        err.detail ||
        err.message;

      const definitive =
        [400, 404, 409].includes(err.status) &&
        definitiveErrors.includes(message);

      if (definitive) {
        try {
          sessionStorage.removeItem(pendingKey(user));
          setPending(null);
          setPreview(null);
          setError(message);
        } catch {
          setError(
            'Recebimento recusado, mas a operação salva não pôde ser limpa. Reenvie a mesma operação.'
          );
        }
      } else {
        setError(
          'Resultado não confirmado. Reenvie a mesma operação antes de iniciar outro recebimento.'
        );
      }

      rejected = true;
    } finally {
      if (!confirmedPayment) {
        busyRef.current = false;
        setBusy(false);
      }
    }

    // Uma falha ao atualizar a tela não torna incerto
    // um pagamento que o servidor já confirmou.
    if (confirmedPayment) {
      try {
        sessionStorage.removeItem(pendingKey(user));
        setPending(null);
        setConfirmed(true);
      } catch {
        setError(
          'Pagamento confirmado, mas não foi possível limpar a operação salva. Reenvie a mesma operação para recuperar a confirmação.'
        );
        busyRef.current = false;
        setBusy(false);
        return;
      }

      try {
        await onResult(confirmedPayment, true);
      } catch {
        setError(
          'Pagamento confirmado. Atualize a tela para consultar o saldo antes de iniciar outro recebimento.'
        );
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    } else if (rejected) {
      try {
        await onResult(null, false);
      } catch {
        // O erro original e a operação pendente são preservados.
      }
    }
  }

  return (
    <form
      className="simplified-payment"
      onSubmit={submit}
    >
      {error && (
        <div
          className="financial-feedback error"
          role="alert"
        >
          {error}
        </div>
      )}

      {confirmed ? (
        <div className="financial-feedback success" role="status">
          Pagamento confirmado. Consulte o saldo atualizado na listagem.
        </div>
      ) : pending ? (
        <div className="payment-pending">
          <AlertTriangle size={22} />

          <strong>Recebimento pendente de confirmação</strong>

          <p>
            Reenvie a operação existente. Não será
            criado um novo pagamento se ela já
            tiver sido registrada.
          </p>

          <p>
            Valor: {formatCurrency(pending.amount)}
          </p>

          <p>
            {paymentMethodLabel[pending.method]}
          </p>
        </div>
      ) : (
        <>
          <div className="payment-client-summary">
            <div>
              <span>Cliente</span>
              <strong>{clientName}</strong>
              {!clientMode && charges.length > 1 && (
                <small>{charges.length} cobranças selecionadas</small>
              )}
            </div>
            <div className="payment-balance-block">
              <span>{clientMode ? 'Saldo disponível' : charges.length === 1 ? 'Saldo da cobrança' : 'Saldo selecionado'}</span>
              <strong className="payment-client-balance">
                {formatCurrency(availableAmount)}
              </strong>
            </div>
          </div>

          {!validSelection && (
            <div
              className="financial-feedback error"
              role="alert"
            >
              Selecione cobranças do mesmo cliente.
            </div>
          )}

          <div className="payment-cash-status">
            {loading
              ? 'Consultando seu caixa...'

              : !canReadCash
                ? 'É necessária permissão de consulta de caixa.'

                : session
                  ? `Caixa aberto: ${
                      session.cashRegister?.name || 'Meu caixa'
                    }`

                  : 'Nenhum caixa aberto.'}
          </div>

          {clientMode && (
            <CampoSelect
              label="O que deseja receber?"
              value={scope}
              onChange={event =>
                changeScope(event.target.value)
              }
              options={[
                {
                  value: 'NON_MONTHLY',
                  label: 'Somente fiado',
                },
                {
                  value: 'MONTHLY',
                  label: 'Somente mensalidades',
                },
                {
                  value: 'ALL',
                  label: 'Fiado e mensalidades',
                },
              ]}
              disabled={busy}
            />
          )}

          <fieldset className="payment-mode">
            <legend>Tipo de pagamento</legend>
            <div className="payment-mode-options">
              <button
                type="button"
                aria-pressed={paymentMode === 'FULL'}
                onClick={() => changeMode('FULL')}
                disabled={busy}
              >
                Integral
              </button>
              <button
                type="button"
                aria-pressed={paymentMode === 'PARTIAL'}
                onClick={() => changeMode('PARTIAL')}
                disabled={busy}
              >
                Parcial
              </button>
            </div>
          </fieldset>

          {paymentMode === 'PARTIAL' && (
            <CampoInput
              label="Valor a receber (R$)"
              inputMode="decimal"
              placeholder="0,00"
              value={partialAmount}
              onChange={event => changeAmount(event.target.value)}
              error={calculation.amountError}
              required
              disabled={busy}
            />
          )}

          <div className="payment-method-fields">
            <CampoSelect
              label="Forma de pagamento"
              value={method}
              onChange={event => changeMethod(event.target.value)}
              options={Object.entries(paymentMethodLabel).map(
                ([value, label]) => ({ value, label })
              )}
              disabled={busy}
            />

            {method === 'CASH' && (
              <CampoInput
                label="Valor entregue (R$)"
                value={tendered ?? amount}
                onChange={event => {
                  setTendered(event.target.value);
                  setError('');
                }}
                error={calculation.cashError}
                inputMode="decimal"
                placeholder="0,00"
                required
                disabled={busy}
              />
            )}
          </div>

          <CampoInput
            label="Observação (opcional)"
            placeholder="Ex.: pagamento de parte do fiado"
            value={note}
            onChange={event => setNote(event.target.value)}
            maxLength={1000}
            disabled={busy}
          />

          <div className="payment-totals" aria-live="polite">
            <div>
              <span>A receber</span>
              <strong>
                {calculation.remaining !== null
                  ? formatCurrency(decimal(calculation.total))
                  : '—'}
              </strong>
            </div>
            {method === 'CASH' && (
              <div>
                <span>Troco</span>
                <strong>
                  {calculation.change !== null
                    ? formatCurrency(decimal(calculation.change))
                    : '—'}
                </strong>
              </div>
            )}
            <div className="payment-remaining">
              <span>Saldo restante</span>
              <strong>
                {preview && clientMode
                  ? formatCurrency(preview.remainingAmount)
                  : calculation.remaining !== null
                    ? formatCurrency(decimal(calculation.remaining))
                    : '—'}
              </strong>
            </div>
          </div>

          {preview && clientMode && (
            <div className="payment-distribution">
              <h3>Distribuição do recebimento</h3>

              {preview.details.map(item => (
                <div
                  className="receipt-allocation"
                  key={item.chargeId}
                >
                  <span>{item.description}</span>

                  <strong>
                    {formatCurrency(item.allocated)}
                  </strong>
                </div>
              ))}

            </div>
          )}
        </>
      )}

      <div className="financial-actions">
        <button
          type="button"
          className="secondary"
          disabled={busy || Boolean(pending)}
          onClick={onClose}
        >
          {confirmed ? 'Fechar' : 'Cancelar'}
        </button>

        {!confirmed && (
        <button
          type="submit"
          disabled={
            busy ||
            (
              !pending &&
              (
                loading ||
                !session ||
                !canReadCash ||
                !validSelection ||
                !calculation.valid
              )
            )
          }
        >
          <Wallet size={17} />

          {busy
            ? 'Processando...'
            : pending
              ? 'Reenviar operação'
              : clientMode && !preview
                ? 'Conferir recebimento'
                : 'Confirmar recebimento'}
        </button>
        )}
      </div>
    </form>
  );
}
