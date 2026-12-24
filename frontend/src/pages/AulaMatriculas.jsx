import React, { useEffect, useRef, useState } from 'react';

import {
  Plus, Search, RefreshCw, GraduationCap,
  CalendarDays, SlidersHorizontal, Wallet, ArrowLeft,
} from 'lucide-react';

import Modal from '../components/Modal.jsx';
import AulaAvulsaForm, {
  readPendingLessonCharge, lessonTimeLabel,
} from './AulaAvulsaForm.jsx';
import ModalFinanceiro from '../components/financeiro/ModalFinanceiro.jsx';
import ReceberCobranca, {
  readPendingPayment
} from '../components/financeiro/ReceberCobranca.jsx';
import cobrancas from '../services/cobrancaService.js';
import '../components/financeiro/financeiro.css';
import PaginacaoLista from '../components/PaginacaoLista.jsx';
import service from '../services/aulaService.js';
import clienteService from '../services/clienteService.js';

import { hasPermission } from '../utils/permissoes.js';
import { financialError } from '../utils/financeiro.js';

function todayBrazil() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date())
      .map(part => [part.type, part.value])
  );

  return `${p.year}-${p.month}-${p.day}`;
}

function formatDate(value) {
  if (!value) return 'Não definido';

  const [year, month, day] = value.split('T')[0].split('-');

  return `${day}/${month}/${year}`;
}

function formatMoney(value) {
  const [whole, decimal = '00'] = String(value).split('.');

  return 'R$ ' +
    whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.') +
    ',' + decimal.padEnd(2, '0');
}

function normalizeMoney(value) {
  const clean = value.trim().replace(',', '.');

  if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) return null;

  const [whole, fraction = ''] = clean.split('.');
  const integer = whole.replace(/^0+(?=\d)/, '');
  const decimal = fraction.padEnd(2, '0');

  if (!/[1-9]/.test(integer + decimal)) return null;

  return integer + '.' + decimal;
}

function enrollmentLabel(row) {
  if (row.status === 'CANCELED') return 'Cancelada';
  if (row.status === 'ENDED') return 'Encerrada';
  if (row.scheduledStart) return 'Início agendado';
  if (row.scheduledEnd) return 'Encerramento agendado';
  return 'Ativa';
}

function EnrollmentForm({ busy, error, onSave, onClose }) {
  const [selectedClient, setSelectedClient] = useState(null);

  const [clientDraft, setClientDraft] = useState('');
  const [clientSearch, setClientSearch] = useState('');
  const [clientPage, setClientPage] = useState(1);
  const [clientRevision, setClientRevision] = useState(0);

  const [clients, setClients] = useState([]);
  const [clientsLoading, setClientsLoading] = useState(true);
  const [clientsMore, setClientsMore] = useState(false);
  const [clientsError, setClientsError] = useState('');

  const [classes, setClasses] = useState([]);
  const [plans, setPlans] = useState([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState('');
  const [optionsRevision, setOptionsRevision] = useState(0);

  const [classId, setClassId] = useState('');
  const [planId, setPlanId] = useState('');
  const [amount, setAmount] = useState('');
  const [firstMonthAmount, setFirstMonthAmount] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [startDate, setStartDate] = useState(todayBrazil());
  const [validation, setValidation] = useState('');

  const selectedPlan = plans.find(p => p.id === planId);

  useEffect(() => {
    if (selectedClient) return;

    const timer = setTimeout(() => {
      setClientSearch(clientDraft.trim());
      setClientPage(1);
    }, 250);

    return () => clearTimeout(timer);
  }, [clientDraft, selectedClient]);

  useEffect(() => {
    if (selectedClient || clientSearch.length < 2) {
      setClients([]);
      setClientsMore(false);
      setClientsLoading(false);
      setClientsError('');
      return;
    }

    let active = true;

    setClientsLoading(true);
    setClientsError('');

    clienteService.list(clientPage, clientSearch)
      .then(result => {
        if (!active) return;

        setClients(
          result.clients.filter(client => client.active)
        );

        setClientsMore(result.hasMore);
      })
      .catch(err => {
        if (!active) return;

        setClients([]);
        setClientsMore(false);
        setClientsError(financialError(err));
      })
      .finally(() => {
        if (active) setClientsLoading(false);
      });

    return () => { active = false; };
  }, [clientPage, clientSearch, clientRevision, selectedClient]);

  useEffect(() => {
    let active = true;

    setOptionsLoading(true);
    setOptionsError('');

    async function loadAll(method, key) {
      const items = [];

      let page = 1;
      let more = true;

      while (active && more) {
        const result = await method({
          status: 'ACTIVE',
          page,
        });

        items.push(...result[key]);
        more = result.hasMore;
        page += 1;
      }

      return items;
    }

    Promise.all([
      loadAll(service.classes, 'classes'),
      loadAll(service.plans, 'plans'),
    ])
      .then(([classRows, planRows]) => {
        if (!active) return;
        setClasses(classRows);
        setPlans(planRows);
      })
      .catch(err => {
        if (active) setOptionsError(financialError(err));
      })
      .finally(() => {
        if (active) setOptionsLoading(false);
      });

    return () => { active = false; };
  }, [optionsRevision]);

  function choosePlan(id) {
    const plan = plans.find(p => p.id === id);

    setPlanId(id);
    setFirstMonthAmount('');

    setAmount(
      plan?.amount?.replace('.', ',') ?? ''
    );

    setDueDay(
      plan?.dueDay == null ? '' : String(plan.dueDay)
    );
  }

  function submit(event) {
    event.preventDefault();

    if (busy || optionsLoading || optionsError) return;

    if (!selectedClient || !classId || !selectedPlan) {
      setValidation('Selecione o cliente, a turma e o plano.');
      return;
    }

    const normalized = normalizeMoney(amount);

    if (!normalized) {
      setValidation('Informe um valor válido e maior que zero.');
      return;
    }

    const firstAmount =
      selectedPlan.billingKind === 'MONTHLY' &&
      firstMonthAmount.trim()
        ? normalizeMoney(firstMonthAmount)
        : null;

    if (
      selectedPlan.billingKind === 'MONTHLY' &&
      firstMonthAmount.trim() &&
      !firstAmount
    ) {
      setValidation('Informe um valor inicial válido e maior que zero.');
      return;
    }

    const day = selectedPlan.billingKind === 'MONTHLY'
      ? Number(dueDay)
      : null;

    if (selectedPlan.billingKind === 'MONTHLY' &&
        (!Number.isInteger(day) || day < 1 || day > 31)) {
      setValidation('Informe um dia de vencimento entre 1 e 31.');
      return;
    }

    if (!startDate) {
      setValidation('Informe a data de início.');
      return;
    }

    setValidation('');

    onSave({
      clientId: selectedClient.id,
      lessonClassId: classId,
      lessonPlanId: planId,
      amount: normalized,
      firstMonthAmount: firstAmount,
      dueDay: day,
      startDate,
    });
  }

  return <Modal
    title="Nova matrícula"
    busy={busy}
    onClose={onClose}
  >
    <form className="lessons-form" onSubmit={submit}>

      <div className="lessons-student-picker">
        <label htmlFor="enrollment-student">Aluno</label>

        {selectedClient ? <div className="lessons-selected-student">
          <div>
            <strong>{selectedClient.name}</strong>

            {selectedClient.phone &&
              <p className="lessons-note">{selectedClient.phone}</p>}
          </div>

          <button type="button" className="secondary"
            disabled={busy}
            onClick={() => {
              setSelectedClient(null);
              setClientDraft('');
              setClientSearch('');
              setClientPage(1);
            }}>
            Trocar
          </button>
        </div> : <>
          <input
            id="enrollment-student"
            value={clientDraft}
            maxLength={120}
            disabled={busy}
            placeholder="Digite o nome do aluno"
            autoComplete="off"
            onChange={e => setClientDraft(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') e.preventDefault();
            }}
          />

          {clientDraft.trim().length < 2
            ? <p className="lessons-note">
                Digite pelo menos duas letras para buscar.
              </p>
            : clientSearch !== clientDraft.trim() || clientsLoading
              ? <p className="lessons-note">
                  Buscando alunos...
                </p>
              : clientsError
                ? <>
                    <p className="financial-feedback error"
                      role="alert">{clientsError}</p>

                    <button type="button"
                      className="secondary"
                      onClick={() => setClientRevision(r => r + 1)}>
                      Tentar novamente
                    </button>
                  </>
                : <div className="lessons-student-results">

                    {clients.length === 0 &&
                      <p className="lessons-note">
                        Nenhum aluno encontrado no cadastro de clientes.
                      </p>}

                    {clients.map(client => <button
                      key={client.id}
                      type="button"
                      className="secondary lessons-student-result"
                      disabled={busy}
                      onClick={() => {
                        setSelectedClient(client);
                        setClientDraft(client.name);
                      }}
                    >
                      <strong>{client.name}</strong>

                      {client.phone &&
                        <span>{client.phone}</span>}
                    </button>)}

                    {(clientPage > 1 || clientsMore) &&
                      <div className="lessons-client-pagination">
                        <button type="button"
                          className="secondary"
                          disabled={busy || clientPage <= 1}
                          onClick={() => setClientPage(p => p - 1)}>
                          Anterior
                        </button>

                        <span>Página {clientPage}</span>

                        <button type="button"
                          className="secondary"
                          disabled={busy || !clientsMore}
                          onClick={() => setClientPage(p => p + 1)}>
                          Próxima
                        </button>
                      </div>}
                  </div>}
        </>}
      </div>

      <label>
        Turma
        <select
          value={classId}
          required
          disabled={busy || optionsLoading || !!optionsError}
          onChange={e => setClassId(e.target.value)}
        >
          <option value="">Selecione uma turma</option>

          {classes.map(row => <option
            key={row.id} value={row.id}>
            {row.name} — {row.modality}
          </option>)}
        </select>
      </label>

      <label>
        Plano de aulas
        <select
          value={planId}
          required
          disabled={busy || optionsLoading || !!optionsError}
          onChange={e => choosePlan(e.target.value)}
        >
          <option value="">Selecione um plano</option>

          {plans.map(plan => <option
            key={plan.id} value={plan.id}>
            {plan.name} — {formatMoney(plan.amount)}
          </option>)}
        </select>
      </label>

      {optionsError && <>
        <p className="financial-feedback error" role="alert">
          {optionsError}
        </p>

        <button type="button" className="secondary"
          disabled={busy || optionsLoading}
          onClick={() => setOptionsRevision(r => r + 1)}>
          Tentar novamente
        </button>
      </>}

      {selectedPlan && <>
        <label>
          Forma de cobrança
          <input
            value={selectedPlan.billingKind === 'MONTHLY'
              ? 'Mensal'
              : 'Por aula'}
            disabled readOnly
          />
        </label>

        <label>
          Valor contratado (R$)
          <input
            value={amount}
            inputMode="decimal"
            required
            disabled={busy}
            placeholder="0,00"
            onChange={e => setAmount(e.target.value)}
          />
        </label>

        {selectedPlan.billingKind === 'MONTHLY' && <label>
          Primeira mensalidade (opcional)
          <input
            value={firstMonthAmount}
            inputMode="decimal"
            disabled={busy}
            placeholder="Mesmo valor mensal"
            onChange={e => setFirstMonthAmount(e.target.value)}
          />

          <span className="lessons-note">
            Deixe em branco para cobrar o valor mensal integral.
          </span>
        </label>}

        {selectedPlan.billingKind === 'MONTHLY' && <label>
          Dia de vencimento
          <input
            type="number"
            min={1} max={31} step={1}
            value={dueDay}
            required
            disabled={busy}
            onChange={e => setDueDay(e.target.value)}
          />
        </label>}
      </>}

      <label>
        Data de início
        <input
          type="date"
          required
          value={startDate}
          disabled={busy}
          onChange={e => setStartDate(e.target.value)}
        />
      </label>

      {(validation || error) &&
        <p className="financial-feedback error" role="alert">
          {validation || error}
        </p>}

      <div className="lessons-actions">
        <button type="button" className="secondary"
          disabled={busy} onClick={onClose}>
          Cancelar
        </button>

        <button type="submit"
          disabled={busy || optionsLoading || !!optionsError}>
          {busy ? 'Salvando...' : 'Matricular aluno'}
        </button>
      </div>
    </form>
  </Modal>;
}

function EndForm({ row, busy, error, onSave, onClose }) {
  const [endDate, setEndDate] = useState(
    row.endDate ?? todayBrazil()
  );

  const cancelsBeforeStart =
    Boolean(endDate && endDate < row.startDate);

  return <Modal
    title={row.scheduledEnd
      ? 'Alterar encerramento'
      : 'Encerrar matrícula'}
    busy={busy}
    onClose={onClose}
  >
    <form className="lessons-form" onSubmit={e => {
      e.preventDefault();
      if (!busy && endDate) onSave({ endDate });
    }}>
      <p>
        Aluno: <strong>{row.client.name}</strong>
      </p>

      <p>
        Turma: <strong>{row.lessonClass.name}</strong>
      </p>

      <label>
        Data de encerramento
        <input
          type="date"
          min={todayBrazil()}
          value={endDate}
          required
          disabled={busy}
          onChange={e => setEndDate(e.target.value)}
        />
      </label>

      <p className="lessons-note">
        {cancelsBeforeStart
          ? 'A matrícula será cancelada antes do início e a vaga será liberada.'
          : 'A vaga permanecerá reservada até a data final, inclusive.'}
      </p>

      {error && <p className="financial-feedback error"
        role="alert">{error}</p>}

      <div className="lessons-actions">
        <button type="button" className="secondary"
          disabled={busy} onClick={onClose}>
          Voltar
        </button>

        <button type="submit" disabled={busy}>
          {busy
            ? 'Processando...'
            : cancelsBeforeStart
              ? 'Confirmar cancelamento'
              : 'Confirmar encerramento'}
        </button>
      </div>
    </form>
  </Modal>;
}


function lessonChargeStatus(charge) {
  if (charge.status === 'CANCELED') {
    return ['Cancelada', 'inactive'];
  }

  if (charge.outstandingAmount === '0.00') {
    return ['Quitada', 'active'];
  }

  const partial = charge.outstandingAmount !== charge.amount;

  if (
    charge.dueDate &&
    charge.dueDate.slice(0, 10) < todayBrazil()
  ) {
    return [
      partial ? 'Vencida · parcial' : 'Vencida',
      'overdue',
    ];
  }

  return [
    partial ? 'Pagamento parcial' : 'Em aberto',
    'pending',
  ];
}

function EnrollmentCharges({
  row, user, csrf, canCancel, onBack
}) {
  const perClass = row.billingKind === 'PER_CLASS';

  const [launching, setLaunching] = useState(false);

  const [launchPending, setLaunchPending] = useState(
    () => Boolean(readPendingLessonCharge(user, row.id))
  );

  const canLaunch = perClass &&
    hasPermission(user, 'lessons.manage') &&
    hasPermission(user, 'charges.create') &&
    (
      launchPending ||
      (row.status !== 'CANCELED' &&
       row.startDate.slice(0, 10) <= todayBrazil())
    );

  const canReceive = hasPermission(user, 'charges.read') &&
    hasPermission(user, 'payments.receive');

  const canReadCash =
    hasPermission(user, 'cash.read') ||
    hasPermission(user, 'cash.read.all');

  const [receiving, setReceiving] = useState(false);
  const [receive, setReceive] = useState(null);
  const [receiptError, setReceiptError] = useState('');
  const [pending, setPending] = useState(
    () => Boolean(readPendingPayment(user))
  );

  const receivingRef = useRef(false);

  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [cancellation, setCancellation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [feedback, setFeedback] = useState('');

  const executing = useRef(false);

  const key = `${page}:${revision}`;
  const current = result?.key === key ? result : null;
  const rows = current?.data?.charges ?? [];
  const loading = !current;

  const refresh = () => setRevision(v => v + 1);

  useEffect(() => {
    let active = true;

    service.enrollmentCharges(row.id, { page })
      .then(data => {
        if (active) setResult({ key, data });
      })
      .catch(err => {
        if (active) {
          setResult({
            key,
            error: financialError(err),
          });
        }
      });

    return () => { active = false; };
  }, [row.id, key]);

  async function openReceipt(charge) {
    if (
      !canReceive ||
      receivingRef.current ||
      receive !== null ||
      cancellation ||
      busy ||
      loading
    ) return;

    receivingRef.current = true;
    setReceiving(true);
    setReceiptError('');
    setFeedback('');

    try {
      if (readPendingPayment(user)) {
        setPending(true);
        setReceive([]);
        return;
      }

      const response = await cobrancas.get(charge.id);
      const latest = response.charge;

      if (
        latest.status !== 'ACTIVE' ||
        latest.outstandingAmount === '0.00'
      ) {
        refresh();
        setReceiptError(
          'Esta cobrança não possui saldo disponível.'
        );
        return;
      }

      setReceive([latest]);

    } catch (err) {
      setReceiptError(financialError(err));
    } finally {
      receivingRef.current = false;
      setReceiving(false);
    }
  }

  function closeReceipt() {
    setReceive(null);
    setPending(Boolean(readPendingPayment(user)));
    refresh();
  }

  function openCancellation(charge) {
    if (
      !canCancel || busy || loading ||
      receivingRef.current || receive !== null
    ) return;

    setActionError('');
    setFeedback('');

    setCancellation({
      charge,
      cancelReason: '',
      cancelKey: crypto.randomUUID(),
    });
  }

  async function cancelCharge(event) {
    event.preventDefault();

    if (
      !canCancel ||
      !cancellation ||
      executing.current
    ) return;

    executing.current = true;
    setBusy(true);
    setActionError('');

    try {
      await service.cancelEnrollmentCharge(
        row.id,
        cancellation.charge.id,
        {
          expectedVersion: cancellation.charge.version,
          cancelReason: cancellation.cancelReason.trim(),
          cancelKey: cancellation.cancelKey,
        },
        csrf
      );

      setCancellation(null);
      setFeedback('Cobrança cancelada com sucesso.');
      refresh();

    } catch (err) {
      setActionError(financialError(err));
    } finally {
      executing.current = false;
      setBusy(false);
    }
  }

  return <div className="lessons-page">

    <div className="lessons-toolbar">
      <h2>{perClass ? 'Aulas avulsas' : 'Mensalidades'}</h2>

      <div className="lessons-toolbar-actions">
        <button type="button" className="secondary"
          disabled={busy || receiving || receive !== null} onClick={onBack}>
          <ArrowLeft size={16}/> Matrículas
        </button>

        <button type="button" className="secondary"
          disabled={busy || loading || receiving || receive !== null || !!cancellation}
          onClick={refresh}>
          <RefreshCw size={16}/> Atualizar
        </button>

        {canLaunch && <button type="button"
          disabled={busy || loading || receiving ||
            receive !== null || !!cancellation ||
            (pending && !launchPending)}
          onClick={() => {
            setFeedback('');
            setLaunching(true);
          }}>
          <Plus size={16}/>
          {launchPending ? 'Retomar lançamento' : 'Lançar aula'}
        </button>}
      </div>
    </div>

    <div className="lessons-card lessons-charge-student">
      <div className="lessons-card-header">
        <div className="lessons-avatar">
          <GraduationCap size={22}/>
        </div>

        <div className="lessons-card-name">
          <h3>{row.client.name}</h3>
          <p className="lessons-note">
            {row.lessonClass.name} · {row.lessonPlan.name}
          </p>
        </div>
      </div>

      <dl className="lessons-class-details">
        <div>
          <dt>Valor contratado</dt>
          <dd>{formatMoney(row.amount)}</dd>
        </div>

        <div>
          <dt>{perClass ? 'Cobrança' : 'Vencimento'}</dt>
          <dd>{perClass ? 'Por aula' : 'Dia ' + row.dueDay}</dd>
        </div>

        <div>
          <dt>Situação da matrícula</dt>
          <dd>{enrollmentLabel(row)}</dd>
        </div>
      </dl>
    </div>

    {feedback && <p className="financial-feedback success"
      role="status">{feedback}</p>}

    {receiptError &&
      <p className="financial-feedback error"
        role="alert">{receiptError}</p>}

    {pending && canReceive &&
      <div className="lessons-card lessons-charge-student">
        <p>Existe um recebimento pendente de confirmação.</p>

        <button type="button" className="secondary"
          disabled={busy || receiving || !!cancellation || receive !== null}
          onClick={() => setReceive([])}>
          Retomar recebimento
        </button>
      </div>}

    {loading
      ? <p className="lessons-empty">Carregando cobranças...</p>
      : current.error
        ? <p className="financial-feedback error"
            role="alert">{current.error}</p>
        : !rows.length
          ? <p className="lessons-empty">
              {perClass
                ? 'Nenhuma aula avulsa lançada.'
                : 'Nenhuma mensalidade gerada até o momento.'}
            </p>
          : <div className="lessons-grid">

            {rows.map(charge => {
              const [label, tone] = lessonChargeStatus(charge);

              const competence = perClass
                ? formatDate(charge.competenceDate) + ' · ' +
                    lessonTimeLabel(charge.origin?.lessonStartMinute)
                : charge.competenceDate
                ? charge.competenceDate.slice(0, 7)
                    .split('-').reverse().join('/')
                : 'Não informada';

              const canceling =
                cancellation?.charge.id === charge.id;

              const allowCancel =
                canCancel &&
                charge.status === 'ACTIVE' &&
                charge.paidAmount === '0.00' &&
                !charge.hasPaymentHistory;

              const allowReceive =
                canReceive &&
                charge.status === 'ACTIVE' &&
                charge.outstandingAmount !== '0.00';

              return <article className="lessons-card"
                key={charge.id}>

                <div className="lessons-card-header">
                  <div className="lessons-avatar">
                    <Wallet size={20}/>
                  </div>

                  <div className="lessons-card-name">
                    <h3>{competence}</h3>
                    <span className={'lessons-status ' + tone}>
                      {label}
                    </span>
                  </div>
                </div>

                <dl className="lessons-class-details">
                  <div>
                    <dt>Vencimento</dt>
                    <dd>{formatDate(charge.dueDate)}</dd>
                  </div>

                  <div>
                    <dt>Recebido</dt>
                    <dd>{formatMoney(charge.paidAmount)}</dd>
                  </div>

                  {charge.status !== 'CANCELED' && <div>
                    <dt>Saldo em aberto</dt>
                    <dd>
                      {formatMoney(charge.outstandingAmount)}
                    </dd>
                  </div>}
                </dl>

                <div className="lessons-plan-value">
                  <strong>{formatMoney(charge.amount)}</strong>
                  <span>{perClass ? 'Aula avulsa' : 'Mensalidade'}</span>
                </div>

                {charge.status === 'CANCELED' &&
                  charge.cancelReason &&
                  <p className="lessons-note">
                    {charge.cancelReason}
                  </p>}

                {(allowReceive || allowCancel) && !canceling &&
                  <div className="lessons-card-actions">

                    {allowReceive && <button type="button"
                      disabled={busy || receiving || receive !== null || !!cancellation}
                      onClick={() => openReceipt(charge)}>
                      <Wallet size={16}/> Receber
                    </button>}

                    {allowCancel && <button type="button"
                      className="secondary"
                      disabled={busy || receiving || receive !== null || !!cancellation}
                      onClick={() => openCancellation(charge)}>
                      {perClass ? 'Cancelar cobrança' : 'Cancelar mensalidade'}
                    </button>}

                  </div>}

                {canceling && <form
                  className="lessons-charge-cancel"
                  onSubmit={cancelCharge}>

                  <strong>Cancelar esta cobrança?</strong>

                  <p className="lessons-note">
                    A matrícula manterá sua situação atual.
                    {perClass
                      ? ' Esta aula não poderá ser cobrada novamente.'
                      : ' Esta competência não será gerada novamente.'}
                  </p>

                  <label>
                    Motivo (opcional)
                    <textarea
                      value={cancellation.cancelReason}
                      maxLength={1000}
                      disabled={busy}
                      onChange={e => setCancellation(prev => ({
                        ...prev,
                        cancelReason: e.target.value,
                      }))}
                    />
                  </label>

                  {actionError &&
                    <p className="financial-feedback error"
                      role="alert">{actionError}</p>}

                  <div className="lessons-card-actions">
                    <button type="button" className="secondary"
                      disabled={busy} onClick={() => {
                        setCancellation(null);
                        setActionError('');
                      }}>
                      Voltar
                    </button>

                    <button type="submit"
                      className="lessons-danger-button"
                      disabled={busy}>
                      {busy ? 'Cancelando...' : 'Confirmar'}
                    </button>
                  </div>
                </form>}

              </article>;
            })}

          </div>}

    {(page > 1 || current?.data?.hasMore) &&
      <PaginacaoLista
        page={page}
        hasMore={!!current?.data?.hasMore}
        loading={loading || busy || receiving || receive !== null || !!cancellation}
        onPageChange={setPage}
      />}

    {launching && canLaunch && <AulaAvulsaForm
      row={row}
      user={user}
      csrf={csrf}
      canReceive={canReceive && !pending}
      canReadCash={canReadCash}
      onClose={() => {
        setLaunching(false);
        setLaunchPending(Boolean(
          readPendingLessonCharge(user, row.id)
        ));
        refresh();
      }}
      onSaved={(_, received) => {
        setLaunching(false);
        setLaunchPending(false);
        setFeedback(received
          ? 'Aula lançada e recebimento confirmado.'
          : 'Aula lançada com sucesso.');
        setPage(1);
        refresh();
      }}
    />}

    {receive !== null && canReceive &&
      <ModalFinanceiro label={perClass ? "Receber aula avulsa" : "Receber mensalidade"}
        locked onClose={() => {}}>
        <ReceberCobranca
          user={user}
          csrf={csrf}
          charges={receive}
          canReadCash={canReadCash}
          canReadClients={hasPermission(user, 'clients.read')}
          onClose={closeReceipt}
          onResult={(_, success) => {
            if (success) {
              closeReceipt();
              setFeedback('Recebimento confirmado.');
            } else {
              refresh();
            }
          }}
        />
      </ModalFinanceiro>}

  </div>;
}

function EnrollmentCard({
  row, canManage, canReadCharges,
  busy, onEnd, onCharges
}) {
  return <article className="lessons-card">
    <div className="lessons-card-header">
      <div className="lessons-avatar">
        <GraduationCap size={21}/>
      </div>

      <div className="lessons-card-name">
        <h3>{row.client.name}</h3>

        <span className={
          'lessons-status ' +
          (row.status === 'ACTIVE' ? 'active' : 'inactive')
        }>
          {enrollmentLabel(row)}
        </span>
      </div>
    </div>

    <dl className="lessons-class-details">
      <div>
        <dt>Turma</dt>
        <dd>{row.lessonClass.name}</dd>
      </div>

      <div>
        <dt>Plano</dt>
        <dd>{row.lessonPlan.name}</dd>
      </div>

      <div>
        <dt>Início</dt>
        <dd>{formatDate(row.startDate)}</dd>
      </div>

      <div>
        <dt>Encerramento</dt>
        <dd>{formatDate(row.endDate)}</dd>
      </div>
    </dl>

    <div className="lessons-plan-value">
      <strong>{formatMoney(row.amount)}</strong>

      <span>
        {row.billingKind === 'MONTHLY'
          ? 'Por mês'
          : 'Por aula'}
      </span>
    </div>

    {row.billingKind === 'MONTHLY' &&
      <p className="lessons-note">
        Vencimento: dia {row.dueDay}
      </p>}

    {row.firstMonthAmount != null &&
      <p className="lessons-note">
        Primeira mensalidade: {formatMoney(row.firstMonthAmount)}
      </p>}

    {(canReadCharges ||
      (canManage && row.status === 'ACTIVE')) &&
      <div className="lessons-card-actions">

        {canReadCharges &&
          <button type="button" disabled={busy}
            onClick={() => onCharges(row)}>
            <Wallet size={16}/>
            {row.billingKind === 'PER_CLASS'
              ? 'Aulas avulsas' : 'Mensalidades'}
          </button>}

        {canManage && row.status === 'ACTIVE' &&
        <button type="button" className="secondary"
          disabled={busy}
          onClick={() => onEnd(row)}>
          <CalendarDays size={16}/>
          {row.scheduledEnd
            ? 'Alterar encerramento'
            : row.scheduledStart
              ? 'Encerrar ou cancelar'
              : 'Encerrar'}
        </button>}
      </div>}
  </article>;
}

export default function AulaMatriculas({ user, csrf }) {
  const canManage = hasPermission(user, 'lessons.manage');
  const canReadCharges = hasPermission(user, 'charges.read');
  const canCancelCharges =
    canManage &&
    canReadCharges &&
    hasPermission(user, 'charges.cancel');

  const [chargesEnrollment, setChargesEnrollment] = useState(null);

  const canReadClients = hasPermission(user, 'clients.read');

  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);

  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [feedback, setFeedback] = useState('');

  const executing = useRef(false);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError('');

    service.enrollments({ search, status, page })
      .then(result => {
        if (!active) return;
        setRows(result.enrollments);
        setHasMore(result.hasMore);
      })
      .catch(err => {
        if (!active) return;
        setRows([]);
        setHasMore(false);
        setError(financialError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [search, status, page, revision]);

  const refresh = () => setRevision(r => r + 1);

  function openModal(kind, row = null) {
    if (busy || !canManage) return;

    if (kind === 'create' && !canReadClients) return;

    setModalError('');
    setFeedback('');
    setModal({ kind, row });
  }

  function closeModal() {
    if (!busy) setModal(null);
  }

  function clearFilters() {
    setDraft('');
    setSearch('');
    setStatus('ACTIVE');
    setPage(1);
    refresh();
  }

  async function save(data) {
    if (!modal || executing.current || !canManage) return;

    if (modal.kind === 'create' && !canReadClients) return;

    executing.current = true;
    setBusy(true);
    setModalError('');
    setFeedback('');

    try {
      if (modal.kind === 'end') {
        await service.endEnrollment(modal.row.id, {
          ...data,
          expectedVersion: modal.row.version,
        }, csrf);

        setFeedback('Situação da matrícula atualizada.');
      } else {
        await service.createEnrollment(data, csrf);

        clearFilters();

        setFeedback('Aluno matriculado com sucesso.');
      }

      setModal(null);
      setPage(1);
      refresh();

    } catch (err) {
      setModalError(financialError(err));
    } finally {
      executing.current = false;
      setBusy(false);
    }
  }

  if (chargesEnrollment && canReadCharges) {
    return <EnrollmentCharges
      key={chargesEnrollment.id}
      row={chargesEnrollment}
      user={user}
      csrf={csrf}
      canCancel={canCancelCharges}
      onBack={() => {
        setChargesEnrollment(null);
        refresh();
      }}
    />;
  }

  return <div className="lessons-page">
    {feedback && <p className="financial-feedback success"
      role="status">{feedback}</p>}

    {error && <p className="financial-feedback error"
      role="alert">{error}</p>}

    <div className="lessons-toolbar">
      <h2>Matrículas</h2>

      <div className="lessons-toolbar-actions">
        <button type="button" className="secondary"
          disabled={busy || loading} onClick={refresh}>
          <RefreshCw size={16}/> Atualizar
        </button>

        {canManage && canReadClients && <button type="button"
          disabled={busy} onClick={() => openModal('create')}>
          <Plus size={16}/> Nova matrícula
        </button>}
      </div>
    </div>

    {canManage && !canReadClients &&
      <p className="lessons-note">
        A consulta de clientes é necessária para novas matrículas.
      </p>}

    <section className="lessons-filter">
      <form className="lessons-search" onSubmit={e => {
        e.preventDefault();
        setSearch(draft.trim());
        setPage(1);
        refresh();
      }}>
        <input
          aria-label="Buscar matrícula"
          placeholder="Aluno, turma ou plano"
          value={draft} maxLength={120}
          onChange={e => setDraft(e.target.value)}
        />

        <button type="submit">
          <Search size={16}/> Buscar
        </button>

        <button type="button" className="secondary"
          aria-expanded={filtersOpen}
          aria-controls="lesson-enrollments-filter-options"
          onClick={() => setFiltersOpen(v => !v)}>
          <SlidersHorizontal size={16}/> Filtros
        </button>
      </form>

      <div id="lesson-enrollments-filter-options"
        className="lessons-filter-options"
        hidden={!filtersOpen}>

        <label>
          Situação
          <select value={status} onChange={e => {
            setStatus(e.target.value);
            setPage(1);
          }}>
            <option value="ACTIVE">Ativas e agendadas</option>
            <option value="ENDED">Encerradas</option>
            <option value="CANCELED">Canceladas</option>
            <option value="ALL">Todas</option>
          </select>
        </label>

        <button type="button" className="secondary"
          onClick={clearFilters}>Limpar</button>
      </div>
    </section>

    {loading
      ? <p className="lessons-empty">Carregando...</p>
      : !error && !rows.length
        ? <p className="lessons-empty">
            Nenhuma matrícula encontrada.
          </p>
        : <div className="lessons-grid">
            {rows.map(row => <EnrollmentCard
              key={row.id}
              row={row}
              busy={busy}
              canManage={canManage}
              canReadCharges={canReadCharges}
              onCharges={setChargesEnrollment}
              onEnd={r => openModal('end', r)}
            />)}
          </div>}

    {(page > 1 || hasMore) && <PaginacaoLista
      page={page}
      hasMore={hasMore}
      loading={loading || busy}
      onPageChange={setPage}
    />}

    {modal?.kind === 'create' && <EnrollmentForm
      busy={busy}
      error={modalError}
      onSave={save}
      onClose={closeModal}
    />}

    {modal?.kind === 'end' && <EndForm
      row={modal.row}
      busy={busy}
      error={modalError}
      onSave={save}
      onClose={closeModal}
    />}
  </div>;
}
