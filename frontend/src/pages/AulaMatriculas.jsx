import React, { useEffect, useRef, useState } from 'react';

import { ArrowLeft, Plus, RefreshCw, Wallet } from 'lucide-react';

import Modal from '../components/Modal.jsx';
import AulaAvulsaForm, {
  readPendingLessonCharge, lessonTimeLabel,
} from './AulaAvulsaForm.jsx';
import ModalFinanceiro from '../components/financeiro/ModalFinanceiro.jsx';
import ReceberCobranca, {
  readPendingPayment
} from '../components/financeiro/ReceberCobranca.jsx';
import cobrancas from '../services/cobrancaService.js';
import ListaCadastros, { DetalhesCadastro } from '../components/cadastros/ListaCadastros.jsx';
import DetalhesCobranca from '../components/financeiro/DetalhesCobranca.jsx';
import ListaContas, { BuscaContas, FiltroSituacao } from '../components/financeiro/ListaContas.jsx';
import service from '../services/aulaService.js';
import clienteService from '../services/clienteService.js';

import { hasPermission } from '../utils/permissoes.js';
import { formatPhone } from '../utils/clientes.js';
import { financialError, formatCurrency } from '../utils/financeiro.js';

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

function normalizeMoney(value) {
  const clean = value.trim().replace(',', '.');

  if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) return null;

  const [whole, fraction = ''] = clean.split('.');
  const integer = whole.replace(/^0+(?=\d)/, '');
  const decimal = fraction.padEnd(2, '0');

  if (!/[1-9]/.test(integer + decimal)) return null;

  return integer + '.' + decimal;
}

const statusOptions = [
  { value: 'ACTIVE', label: 'Ativas' },
  { value: 'ENDED', label: 'Encerradas' },
  { value: 'CANCELED', label: 'Canceladas' },
  { value: 'ALL', label: 'Todas' },
];

function enrollmentBadge(row) {
  if (row.scheduledStart) return { label: `Começa em ${formatDate(row.startDate)}`, tone: 'info' };
  if (row.scheduledEnd) return { label: `Termina em ${formatDate(row.endDate)}`, tone: 'warning' };
  const label = enrollmentLabel(row);
  return label === 'Ativa' ? null : { label };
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
              <p className="lessons-note">{formatPhone(selectedClient.phone)}</p>}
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
                        <span>{formatPhone(client.phone)}</span>}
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
            {row.name} ({row.modality})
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
            {plan.name} ({formatCurrency(plan.amount)})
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
  const [details, setDetails] = useState(null);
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

  const locked = busy || receiving || receive !== null || Boolean(cancellation);

  const canAct = charge => canReceive &&
    charge.status === 'ACTIVE' &&
    charge.outstandingAmount !== '0.00';

  const canCancelCharge = charge => canCancel &&
    charge.status === 'ACTIVE' &&
    charge.paidAmount === '0.00' &&
    !charge.hasPaymentHistory;

  function chargeTitle(charge) {
    if (perClass) {
      return `Aula de ${formatDate(charge.competenceDate)}, ` +
        lessonTimeLabel(charge.origin?.lessonStartMinute);
    }
    return charge.competenceDate
      ? `Mensalidade de ${formatDate(charge.competenceDate).slice(3)}`
      : 'Mensalidade';
  }

  return <div className="record-page lessons-page">
    <div className="record-back">
      <button type="button"
        disabled={busy || receiving || receive !== null} onClick={onBack}>
        <ArrowLeft size={18} aria-hidden="true"/> Todas as matrículas
      </button>

      <div>
        <button type="button" className="secondary bill-icon-button"
          aria-label="Atualizar" disabled={loading || locked} onClick={refresh}>
          <RefreshCw size={17}/>
        </button>

        {canLaunch && <button type="button"
          disabled={loading || locked || (pending && !launchPending)}
          onClick={() => {
            setFeedback('');
            setLaunching(true);
          }}>
          <Plus size={18} aria-hidden="true"/>
          {launchPending ? 'Retomar lançamento' : 'Lançar aula'}
        </button>}
      </div>
    </div>

    <div className="record-heading">
      <h2>{row.client.name}</h2>
      <p>
        {row.lessonClass.name} · {formatCurrency(row.amount)}
        {perClass ? ' por aula' : ` por mês, vence dia ${row.dueDay}`}
        {enrollmentLabel(row) !== 'Ativa' && ` · ${enrollmentLabel(row)}`}
      </p>
    </div>

    {feedback && <p className="financial-feedback success"
      role="status">{feedback}</p>}

    {receiptError &&
      <p className="financial-feedback error"
        role="alert">{receiptError}</p>}

    {pending && canReceive &&
      <div className="record-pending">
        <span>Existe um recebimento pendente de confirmação.</span>

        <button type="button" className="secondary"
          disabled={locked}
          onClick={() => setReceive([])}>
          Retomar recebimento
        </button>
      </div>}

    <ListaContas
      label={perClass ? 'Lista de aulas avulsas' : 'Lista de mensalidades'}
      items={rows}
      loading={loading}
      error={Boolean(current?.error)}
      emptyTitle={perClass ? 'Nenhuma aula lançada' : 'Nenhuma mensalidade gerada'}
      emptyText={perClass
        ? 'Use Lançar aula para registrar a primeira.'
        : 'As mensalidades aparecem aqui quando são geradas.'}
      describe={charge => ({
        title: chargeTitle(charge),
        subtitle: charge.cancelReason ||
          (perClass ? row.lessonClass.name : charge.description),
      })}
      settledLabel="recebido"
      actionLabel="Receber"
      canAct={canAct}
      onAction={openReceipt}
      onDetails={setDetails}
      disabled={locked}
      page={page}
      hasMore={Boolean(current?.data?.hasMore)}
      onPage={setPage}
    />

    {details &&
      <ModalFinanceiro label={chargeTitle(details)} onClose={() => setDetails(null)}>
        <DetalhesCobranca
          charge={details}
          onClose={() => setDetails(null)}
          onCancel={canCancelCharge(details) && !locked ? () => {
            setDetails(null);
            openCancellation(details);
          } : undefined}
          onReceive={canAct(details) && !locked ? () => {
            setDetails(null);
            openReceipt(details);
          } : undefined}
        />
      </ModalFinanceiro>}

    {cancellation && <Modal
      title={perClass ? 'Cancelar cobrança' : 'Cancelar mensalidade'}
      busy={busy}
      onClose={() => { setCancellation(null); setActionError(''); }}
    >
      <form className="lessons-form" onSubmit={cancelCharge}>
        <div className="lessons-selected-student">
          <strong>{chargeTitle(cancellation.charge)}</strong>
          <strong>{formatCurrency(cancellation.charge.amount)}</strong>
        </div>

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
            rows={3}
            disabled={busy}
            onChange={e => {
              const { value } = e.target;
              setCancellation(prev => ({ ...prev, cancelReason: value }));
            }}
          />
        </label>

        {actionError &&
          <p className="financial-feedback error"
            role="alert">{actionError}</p>}

        <div className="lessons-actions">
          <button type="button" className="secondary"
            disabled={busy} onClick={() => {
              setCancellation(null);
              setActionError('');
            }}>
            Voltar
          </button>

          <button type="submit" className="lessons-danger-button" disabled={busy}>
            {busy ? 'Cancelando...' : 'Confirmar cancelamento'}
          </button>
        </div>
      </form>
    </Modal>}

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

export default function AulaMatriculas({ user, csrf, abas }) {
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

  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);

  const [modal, setModal] = useState(null);
  const [details, setDetails] = useState(null);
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

  function showCharges(row) {
    setDetails(null);
    setFeedback('');
    setChargesEnrollment(row);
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

  return <div className="record-page lessons-page">
    <div className="bill-toolbar">
      {abas}
      {canManage && canReadClients && <div className="bill-toolbar-actions">
        <button type="button" disabled={busy}
          onClick={() => openModal('create')}>
          <Plus size={18} aria-hidden="true"/> Nova matrícula
        </button>
      </div>}
    </div>

    {feedback && <p className="financial-feedback success"
      role="status">{feedback}</p>}

    {canManage && !canReadClients &&
      <p className="lessons-note">
        A consulta de clientes é necessária para novas matrículas.
      </p>}

    <BuscaContas
      placeholder="Buscar aluno, turma ou plano"
      value={draft}
      onChange={e => setDraft(e.target.value)}
      onSubmit={e => {
        e.preventDefault();
        setSearch(draft.trim());
        setPage(1);
        refresh();
      }}
      onClear={clearFilters}
      onRefresh={refresh}
      busy={busy}
    />

    <FiltroSituacao
      options={statusOptions}
      value={status}
      onChange={value => { setStatus(value); setPage(1); }}
    />

    <ListaCadastros
      label="Lista de matrículas"
      items={rows}
      loading={loading}
      error={error}
      onRetry={refresh}
      emptyTitle="Nenhuma matrícula encontrada"
      emptyText="Confira a busca ou troque a situação."
      describe={row => ({
        title: row.client.name,
        subtitle: row.lessonClass.name,
        badge: enrollmentBadge(row),
        value: formatCurrency(row.amount),
        note: row.billingKind === 'MONTHLY' ? `vence dia ${row.dueDay}` : 'por aula',
        action: canReadCharges ? {
          label: row.billingKind === 'PER_CLASS' ? 'Aulas avulsas' : 'Mensalidades',
          icon: Wallet, disabled: busy, onClick: () => showCharges(row),
        } : null,
      })}
      onOpen={setDetails}
      page={page}
      hasMore={hasMore}
      onPage={setPage}
    />

    {details && <DetalhesCadastro
      title={details.client.name}
      onClose={() => setDetails(null)}
      fields={[
        ['Turma', details.lessonClass.name],
        ['Plano', details.lessonPlan.name],
        ['Valor', `${formatCurrency(details.amount)} ${details.billingKind === 'MONTHLY' ? 'por mês' : 'por aula'}`],
        ['Vencimento', details.billingKind === 'MONTHLY' && `Dia ${details.dueDay}`],
        ['Primeira mensalidade', details.firstMonthAmount && formatCurrency(details.firstMonthAmount)],
        ['Início', formatDate(details.startDate)],
        ['Encerramento', details.endDate && formatDate(details.endDate)],
        ['Situação', enrollmentLabel(details)],
      ]}
    >
      {canManage && details.status === 'ACTIVE' && <button type="button"
        className="record-danger"
        onClick={() => { setDetails(null); openModal('end', details); }}>
        {details.scheduledEnd
          ? 'Alterar encerramento'
          : details.scheduledStart ? 'Encerrar ou cancelar' : 'Encerrar'}
      </button>}
      {canReadCharges && <button type="button" onClick={() => showCharges(details)}>
        <Wallet size={16} aria-hidden="true"/>
        {details.billingKind === 'PER_CLASS' ? 'Aulas avulsas' : 'Mensalidades'}
      </button>}
    </DetalhesCadastro>}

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
