import React, { useEffect, useRef, useState } from 'react';

import Modal from '../components/Modal.jsx';
import service from '../services/aulaService.js';
import caixaService from '../services/caixaService.js';

import {
  financialError,
  formatCurrency,
  formatDateOnly,
  moneyToDecimal,
  paymentMethodLabel,
  todayCivil,
} from '../utils/financeiro.js';

function pendingKey(user, enrollmentId) {
  return 'alla-lesson-session:' +
    user.arena.id + ':' + user.id + ':' + enrollmentId;
}

export function readPendingLessonCharge(user, enrollmentId) {
  try {
    return JSON.parse(
      sessionStorage.getItem(
        pendingKey(user, enrollmentId)
      ) || 'null'
    );
  } catch {
    return null;
  }
}

function cents(value) {
  return BigInt(moneyToDecimal(value).replace('.', ''));
}

function decimal(value) {
  return String(value / 100n) + '.' +
    String(value % 100n).padStart(2, '0');
}

export function lessonTimeLabel(minute) {
  if (!Number.isInteger(minute)) return 'Não informado';

  return String(Math.floor(minute / 60)).padStart(2, '0') +
    ':' + String(minute % 60).padStart(2, '0');
}

export default function AulaAvulsaForm({
  row, user, csrf, canReceive, canReadCash, onClose, onSaved
}) {
  const today = todayCivil();
  const startDate = row.startDate.slice(0, 10);
  const endDate = row.endDate?.slice(0, 10);

  const maxDate = endDate && endDate < today
    ? endDate : today;

  const [date, setDate] = useState(maxDate);
  const [time, setTime] = useState('');
  const [dueDate, setDueDate] = useState(maxDate);
  const [mode, setMode] = useState('OPEN');
  const [method, setMethod] = useState('CASH');
  const [tendered, setTendered] = useState(row.amount);

  const [session, setSession] = useState(null);
  const [loadingCash, setLoadingCash] = useState(false);
  const [cashError, setCashError] = useState('');
  const [cashRevision, setCashRevision] = useState(0);

  const [pending, setPending] = useState(
    () => readPendingLessonCharge(user, row.id)
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const executing = useRef(false);
  const storageKey = pendingKey(user, row.id);

  const immediate = mode === 'RECEIVE';

  useEffect(() => {
    if (!immediate || !canReceive || !canReadCash || pending) return;

    let active = true;

    setLoadingCash(true);
    setCashError('');
    setSession(null);

    async function load() {
      try {
        let page = 1;
        let found = null;
        let more = true;

        while (active && more && !found) {
          const result = await caixaService.listSessions({
            page,
            status: 'OPEN',
          });

          found = result.sessions.find(
            item => item.operatorId === user.id
          ) || null;

          more = result.hasMore;
          page++;
        }

        if (active) setSession(found);
      } catch (err) {
        if (active) {
          setCashError(financialError(
            err, 'Não foi possível consultar o caixa.'
          ));
        }
      } finally {
        if (active) setLoadingCash(false);
      }
    }

    load();

    return () => { active = false; };
  }, [
    immediate, canReceive, canReadCash,
    user.id, user.arena.id, cashRevision, pending,
  ]);

  let change = null;

  if (immediate && method === 'CASH') {
    try {
      const difference = cents(tendered) - cents(row.amount);

      if (difference >= 0n) change = decimal(difference);
    } catch {
      // A validação será exibida ao confirmar.
    }
  }

  async function submit(event) {
    event.preventDefault();

    if (executing.current) return;

    let payload = pending;

    setError('');

    if (!payload) {
      try {
        if (!date || date < startDate || date > maxDate) {
          throw new Error('Informe uma data dentro da vigência da matrícula.');
        }

        if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(time)) {
          throw new Error('Informe o horário da aula.');
        }

        if (!immediate && (!dueDate || dueDate < date)) {
          throw new Error('Informe um vencimento igual ou posterior à aula.');
        }

        const [hour, minute] = time.split(':').map(Number);

        payload = {
          lessonDate: date,
          startMinute: hour * 60 + minute,
          dueDate: immediate ? date : dueDate,
          operationKey: crypto.randomUUID(),
        };

        if (immediate) {
          if (!canReceive || !canReadCash || !session) {
            throw new Error('É necessário possuir um caixa aberto.');
          }

          const delivered = method === 'CASH'
            ? moneyToDecimal(tendered, { allowZero: false })
            : row.amount;

          if (cents(delivered) < cents(row.amount)) {
            throw new Error('O valor entregue deve cobrir o valor integral da aula.');
          }

          payload.payment = {
            sessionId: session.id,
            method,
            tenderedAmount: delivered,
          };
        }

        try {
          sessionStorage.setItem(
            storageKey, JSON.stringify(payload)
          );
        } catch {
          throw new Error(
            'Não foi possível guardar a tentativa. Nenhum lançamento foi enviado.'
          );
        }

        setPending(payload);
      } catch (err) {
        setError(err.message);
        return;
      }
    }

    executing.current = true;
    setBusy(true);

    try {
      const result = await service.createSessionCharge(
        row.id, payload, csrf
      );

      if (!result?.charge?.id) {
        throw new Error('Resposta sem identificação da cobrança.');
      }

      sessionStorage.removeItem(storageKey);
      setPending(null);

      onSaved(result.charge, Boolean(payload.payment));
    } catch (err) {
      const definitiveErrors = [
        'Cliente não encontrado',
        'Cliente inativo',
        'Limite de fiado excedido',
        'Caixa aberto não encontrado',
        'Caixa pertence a outro operador',
        'Aula fora da vigência da matrícula',
        'Esta aula já possui cobrança cadastrada',
        'A matrícula não possui cobrança por aula',
        'O recebimento imediato deve quitar o valor integral da aula',
        'Troco permitido somente em dinheiro',
      ];

      if (
        [400, 404, 409].includes(err.status) &&
        (
          definitiveErrors.includes(err.detail) ||
          /futur/i.test(err.detail || '')
        )
      ) {
        sessionStorage.removeItem(storageKey);
        setPending(null);
        setError(financialError(err));
      } else {
        setError(
          financialError(err) +
          ' Confira o histórico ou tente confirmar novamente a mesma operação.'
        );
      }
    } finally {
      executing.current = false;
      setBusy(false);
    }
  }

  return <Modal
    title="Lançar aula avulsa"
    busy={busy}
    onClose={() => {
      if (!executing.current) onClose();
    }}
  >
    <form className="lessons-form" onSubmit={submit}>

      <div className="lessons-session-summary">
        <span>{row.client.name} · {row.lessonClass.name}</span>
        <strong>{formatCurrency(row.amount)}</strong>
        <small>Valor contratado por aula</small>
      </div>

      {pending ? <>
        <p className="financial-feedback" role="status">
          Existe um lançamento aguardando confirmação.
          Uma nova tentativa utilizará os mesmos dados.
        </p>

        <dl className="lessons-class-details">
          <div>
            <dt>Data e horário</dt>
            <dd>
              {formatDateOnly(pending.lessonDate)}
              {' · '}{lessonTimeLabel(pending.startMinute)}
            </dd>
          </div>

          <div>
            <dt>Operação</dt>
            <dd>{pending.payment
              ? paymentMethodLabel[pending.payment.method]
              : 'Deixar em aberto'}</dd>
          </div>
        </dl>
      </> : <>

        <div className="lessons-schedule-fields">
          <label>
            Data da aula
            <input type="date"
              required
              min={startDate}
              max={maxDate}
              value={date}
              onChange={e => {
                setDate(e.target.value);
                setDueDate(e.target.value);
              }}
            />
          </label>

          <label>
            Horário de início
            <input type="time"
              required
              value={time}
              onChange={e => setTime(e.target.value)}
            />
          </label>
        </div>

        <fieldset className="lessons-session-mode">
          <legend>Como deseja cobrar?</legend>

          <div>
            <button type="button"
              className={mode === 'OPEN' ? '' : 'secondary'}
              aria-pressed={mode === 'OPEN'}
              onClick={() => setMode('OPEN')}>
              Deixar em aberto
            </button>

            {canReceive && canReadCash &&
              <button type="button"
                className={immediate ? '' : 'secondary'}
                aria-pressed={immediate}
                onClick={() => setMode('RECEIVE')}>
                Receber agora
              </button>}
          </div>
        </fieldset>

        {!immediate ? <>
          <label>
            Vencimento
            <input type="date"
              required
              min={date}
              value={dueDate}
              onChange={e => setDueDate(e.target.value)}
            />
          </label>

          <p className="lessons-note">
            A cobrança ficará disponível nas contas a receber.
          </p>
        </> : <>

          {loadingCash
            ? <p className="lessons-note">Consultando caixa...</p>
            : session
              ? <p className="financial-feedback success">
                  Caixa: {session.cashRegister?.name || 'Meu caixa'}
                </p>
              : <div>
                  <p className="financial-feedback error">
                    {cashError || 'Você não possui um caixa aberto.'}
                  </p>
                  <button type="button" className="secondary"
                    onClick={() => setCashRevision(r => r + 1)}>
                    Consultar novamente
                  </button>
                </div>}

          <label>
            Forma de pagamento
            <select value={method}
              onChange={e => {
                setMethod(e.target.value);
                setTendered(row.amount);
              }}>
              {Object.entries(paymentMethodLabel).map(
                ([value, label]) =>
                  <option key={value} value={value}>{label}</option>
              )}
            </select>
          </label>

          {method === 'CASH' && <>
            <label>
              Valor entregue (R$)
              <input
                inputMode="decimal"
                value={tendered}
                onChange={e => setTendered(e.target.value)}
                required
              />
            </label>

            <div className="lessons-session-change">
              <span>Troco</span>
              <strong>{formatCurrency(change)}</strong>
            </div>
          </>}

        </>}
      </>}

      {error && <p className="financial-feedback error"
        role="alert">{error}</p>}

      <div className="lessons-actions">
        <button type="button" className="secondary"
          disabled={busy} onClick={onClose}>
          {pending ? 'Voltar ao histórico' : 'Cancelar'}
        </button>

        <button type="submit"
          disabled={busy || (!pending && immediate &&
            (loadingCash || !session))}>
          {busy ? 'Processando...' :
            pending ? 'Confirmar novamente' :
            immediate ? 'Lançar e receber' : 'Lançar cobrança'}
        </button>
      </div>
    </form>
  </Modal>;
}
