import React, { useEffect, useRef, useState } from 'react';
import {
  Plus, Search, RefreshCw, Pencil,
  Power, ClipboardList, SlidersHorizontal,
} from 'lucide-react';

import Modal from '../components/Modal.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';
import service from '../services/aulaService.js';
import { hasPermission } from '../utils/permissoes.js';
import { financialError } from '../utils/financeiro.js';

function normalizeMoney(value) {
  const clean = value.trim().replace(',', '.');

  if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) {
    return null;
  }

  const [whole, fraction = ''] = clean.split('.');
  const integer = whole.replace(/^0+(?=\d)/, '');
  const decimal = fraction.padEnd(2, '0');

  if (!/[1-9]/.test(integer + decimal)) return null;

  return integer + '.' + decimal;
}

function formatMoney(value) {
  const [whole, decimal = '00'] = String(value).split('.');
  return 'R$ ' + whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
    + ',' + decimal.padEnd(2, '0');
}

function billingLabel(kind) {
  return kind === 'MONTHLY' ? 'Mensal' : 'Por aula';
}

function planData(plan) {
  return {
    name: plan.name,
    description: plan.description,
    billingKind: plan.billingKind,
    amount: plan.amount,
    dueDay: plan.dueDay,
  };
}

function PlanForm({ plan, busy, error, onSave, onClose }) {
  const [name, setName] = useState(plan?.name ?? '');
  const [description, setDescription] = useState(plan?.description ?? '');
  const [billingKind, setBillingKind] = useState(
    plan?.billingKind ?? 'MONTHLY'
  );
  const [amount, setAmount] = useState(
    plan?.amount?.replace('.', ',') ?? ''
  );
  const [dueDay, setDueDay] = useState(
    plan?.dueDay == null ? '' : String(plan.dueDay)
  );
  const [validation, setValidation] = useState('');

  function submit(event) {
    event.preventDefault();
    if (busy) return;

    const normalized = normalizeMoney(amount);

    if (!name.trim()) {
      setValidation('Informe o nome do plano.');
      return;
    }

    if (!normalized) {
      setValidation('Informe um valor válido e maior que zero.');
      return;
    }

    const day = billingKind === 'MONTHLY'
      ? Number(dueDay)
      : null;

    if (billingKind === 'MONTHLY' &&
        (!Number.isInteger(day) || day < 1 || day > 31)) {
      setValidation('Informe um dia de vencimento entre 1 e 31.');
      return;
    }

    setValidation('');

    onSave({
      name: name.trim(),
      description: description.trim() || null,
      billingKind,
      amount: normalized,
      dueDay: day,
    });
  }

  return <Modal
    title={plan ? 'Editar plano' : 'Novo plano'}
    busy={busy}
    onClose={onClose}
  >
    <form className="lessons-form" onSubmit={submit}>
      <label>
        Nome do plano
        <input value={name} maxLength={120}
          required disabled={busy}
          placeholder="Ex.: Plano mensal"
          onChange={e => setName(e.target.value)}/>
      </label>

      <label>
        Forma de cobrança
        <select value={billingKind} disabled={busy}
          onChange={e => setBillingKind(e.target.value)}>
          <option value="MONTHLY">Mensal</option>
          <option value="PER_CLASS">Por aula</option>
        </select>
      </label>

      <label>
        {billingKind === 'MONTHLY'
          ? 'Valor mensal (R$)'
          : 'Valor por aula (R$)'}
        <input value={amount}
          inputMode="decimal"
          placeholder="0,00"
          required disabled={busy}
          onChange={e => setAmount(e.target.value)}/>
      </label>

      {billingKind === 'MONTHLY' && <label>
        Dia de vencimento
        <input type="number"
          min={1} max={31} step={1}
          value={dueDay} required disabled={busy}
          placeholder="1 a 31"
          onChange={e => setDueDay(e.target.value)}/>
      </label>}

      <label>
        Descrição (opcional)
        <textarea value={description}
          rows={3} maxLength={500}
          disabled={busy}
          onChange={e => setDescription(e.target.value)}/>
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

        <button type="submit" disabled={busy}>
          {busy ? 'Salvando...' : 'Salvar plano'}
        </button>
      </div>
    </form>
  </Modal>;
}

function PlanCard({ plan, busy, canManage, onEdit, onStatus }) {
  return <article className="lessons-card">
    <div className="lessons-card-header">
      <div className="lessons-avatar">
        <ClipboardList size={21}/>
      </div>

      <div className="lessons-card-name">
        <h3>{plan.name}</h3>
        <span className={
          'lessons-status ' + (plan.active ? 'active' : 'inactive')
        }>
          {plan.active ? 'Ativo' : 'Inativo'}
        </span>
      </div>
    </div>

    <div className="lessons-plan-value">
      <strong>{formatMoney(plan.amount)}</strong>
      <span>{billingLabel(plan.billingKind)}</span>
    </div>

    {plan.billingKind === 'MONTHLY' &&
      <p className="lessons-note">
        Vencimento: dia {plan.dueDay}
      </p>}

    {plan.description &&
      <p className="lessons-note">{plan.description}</p>}

    {canManage && <div className="lessons-card-actions">
      <button type="button" className="secondary"
        disabled={busy} onClick={() => onEdit(plan)}>
        <Pencil size={16}/> Editar
      </button>

      <button type="button" className="secondary"
        disabled={busy} onClick={() => onStatus(plan)}>
        <Power size={16}/>
        {plan.active ? 'Inativar' : 'Reativar'}
      </button>
    </div>}
  </article>;
}

export default function AulaPlanos({ user, csrf }) {
  const canManage = hasPermission(user, 'lessons.manage');

  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [billingKind, setBillingKind] = useState('ALL');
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

    service.plans({ search, status, billingKind, page })
      .then(result => {
        if (!active) return;
        setRows(result.plans);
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
  }, [search, status, billingKind, page, revision]);

  const refresh = () => setRevision(r => r + 1);

  function openModal(kind, plan = null) {
    if (busy || !canManage) return;
    setModalError('');
    setFeedback('');
    setModal({ kind, plan });
  }

  function closeModal() {
    if (!busy) setModal(null);
  }

  function clearFilters() {
    setDraft('');
    setSearch('');
    setStatus('ACTIVE');
    setBillingKind('ALL');
    setPage(1);
    refresh();
  }

  async function save(data) {
    if (!modal || executing.current || !canManage) return;

    executing.current = true;
    setBusy(true);
    setModalError('');
    setFeedback('');

    try {
      const plan = modal.plan;

      if (modal.kind === 'status') {
        await service.updatePlan(plan.id, {
          ...planData(plan),
          active: !plan.active,
          expectedVersion: plan.version,
        }, csrf);
      } else if (plan) {
        await service.updatePlan(plan.id, {
          ...data,
          active: plan.active,
          expectedVersion: plan.version,
        }, csrf);
      } else {
        await service.createPlan(data, csrf);
        clearFilters();
      }

      setModal(null);
      setPage(1);
      setFeedback('Plano salvo com sucesso.');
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
      <h2>Planos de aulas</h2>

      <div className="lessons-toolbar-actions">
        <button type="button" className="secondary"
          disabled={busy || loading} onClick={refresh}>
          <RefreshCw size={16}/> Atualizar
        </button>

        {canManage && <button type="button"
          disabled={busy} onClick={() => openModal('create')}>
          <Plus size={16}/> Novo plano
        </button>}
      </div>
    </div>

    <section className="lessons-filter">
      <form className="lessons-search" onSubmit={e => {
        e.preventDefault();
        setSearch(draft.trim());
        setPage(1);
        refresh();
      }}>
        <input aria-label="Buscar plano"
          placeholder="Nome do plano"
          value={draft} maxLength={120}
          onChange={e => setDraft(e.target.value)}/>

        <button type="submit">
          <Search size={16}/> Buscar
        </button>

        <button type="button" className="secondary"
          aria-expanded={filtersOpen}
          aria-controls="lesson-plans-filter-options"
          onClick={() => setFiltersOpen(v => !v)}>
          <SlidersHorizontal size={16}/> Filtros
        </button>
      </form>

      <div id="lesson-plans-filter-options"
        className="lessons-filter-options"
        hidden={!filtersOpen}>

        <label>
          Situação
          <select value={status} onChange={e => {
            setStatus(e.target.value);
            setPage(1);
          }}>
            <option value="ACTIVE">Ativos</option>
            <option value="INACTIVE">Inativos</option>
            <option value="ALL">Todos</option>
          </select>
        </label>

        <label>
          Cobrança
          <select value={billingKind} onChange={e => {
            setBillingKind(e.target.value);
            setPage(1);
          }}>
            <option value="ALL">Todas</option>
            <option value="MONTHLY">Mensal</option>
            <option value="PER_CLASS">Por aula</option>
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
            Nenhum plano encontrado.
          </p>
        : <div className="lessons-grid">
            {rows.map(plan => <PlanCard
              key={plan.id}
              plan={plan}
              busy={busy}
              canManage={canManage}
              onEdit={p => openModal('edit', p)}
              onStatus={p => openModal('status', p)}
            />)}
          </div>}

    {(page > 1 || hasMore) && <PaginacaoLista
      page={page}
      hasMore={hasMore}
      loading={loading || busy}
      onPageChange={setPage}
    />}

    {modal && modal.kind !== 'status' && <PlanForm
      plan={modal.plan}
      busy={busy}
      error={modalError}
      onSave={save}
      onClose={closeModal}
    />}

    {modal?.kind === 'status' && <Modal
      title={modal.plan.active ? 'Inativar plano' : 'Reativar plano'}
      busy={busy}
      onClose={closeModal}
    >
      <div className="lessons-form">
        <p>Confirma a alteração de situação de
          {' '}<strong>{modal.plan.name}</strong>?</p>

        <p className="lessons-note">
          O histórico do plano será preservado.
        </p>

        {modalError && <p className="financial-feedback error"
          role="alert">{modalError}</p>}

        <div className="lessons-actions">
          <button type="button" className="secondary"
            disabled={busy} onClick={closeModal}>
            Cancelar
          </button>

          <button type="button" disabled={busy}
            onClick={() => save()}>
            {busy ? 'Processando...' : 'Confirmar'}
          </button>
        </div>
      </div>
    </Modal>}
  </div>;
}
