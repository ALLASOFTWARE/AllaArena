import React, { useEffect, useRef, useState } from 'react';

import {
  Plus, Search, RefreshCw, GraduationCap,
  CalendarDays, SlidersHorizontal,
} from 'lucide-react';

import Modal from '../components/Modal.jsx';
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

function EnrollmentCard({ row, canManage, busy, onEnd }) {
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

    {canManage && row.status === 'ACTIVE' &&
      <div className="lessons-card-actions">
        <button type="button" className="secondary"
          disabled={busy}
          onClick={() => onEnd(row)}>
          <CalendarDays size={16}/>
          {row.scheduledEnd
            ? 'Alterar encerramento'
            : row.scheduledStart
              ? 'Encerrar ou cancelar'
              : 'Encerrar'}
        </button>
      </div>}
  </article>;
}

export default function AulaMatriculas({ user, csrf }) {
  const canManage = hasPermission(user, 'lessons.manage');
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
