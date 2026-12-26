import React, { useEffect, useRef, useState } from 'react';
import { Pencil, Plus } from 'lucide-react';

import Modal from '../components/Modal.jsx';
import CampoSelect from '../components/CampoSelect.jsx';
import ListaCadastros, { DetalhesCadastro } from '../components/cadastros/ListaCadastros.jsx';
import { BuscaContas, FiltroSituacao } from '../components/financeiro/ListaContas.jsx';
import { EscolhaOpcoes } from '../components/financeiro/FormasPagamento.jsx';
import service from '../services/aulaService.js';
import { hasPermission } from '../utils/permissoes.js';
import { financialError, formatCurrency } from '../utils/financeiro.js';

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

const statusOptions = [
  { value: 'ACTIVE', label: 'Ativos' },
  { value: 'INACTIVE', label: 'Inativos' },
  { value: 'ALL', label: 'Todos' },
];

const billingOptions = [
  { value: 'MONTHLY', label: 'Mensal' },
  { value: 'PER_CLASS', label: 'Por aula' },
];

function billingLabel(kind) {
  return kind === 'MONTHLY' ? 'por mês' : 'por aula';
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

      <EscolhaOpcoes
        label="Forma de cobrança"
        options={billingOptions}
        value={billingKind}
        disabled={busy}
        onChange={setBillingKind}
      />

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

export default function AulaPlanos({ user, csrf, abas }) {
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
    setFiltersOpen(false);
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
      setFeedback(plan ? 'Plano atualizado.' : 'Plano cadastrado.');
      refresh();
    } catch (err) {
      setModalError(financialError(err));
    } finally {
      executing.current = false;
      setBusy(false);
    }
  }

  return <div className="record-page lessons-page">
    <div className="bill-toolbar">
      {abas}
      {canManage && <div className="bill-toolbar-actions">
        <button type="button" disabled={busy}
          onClick={() => openModal('create')}>
          <Plus size={18} aria-hidden="true"/> Novo plano
        </button>
      </div>}
    </div>

    {feedback && <p className="financial-feedback success"
      role="status">{feedback}</p>}

    <BuscaContas
      placeholder="Buscar plano"
      value={draft}
      onChange={e => setDraft(e.target.value)}
      onSubmit={e => {
        e.preventDefault();
        setSearch(draft.trim());
        setPage(1);
        setFiltersOpen(false);
        refresh();
      }}
      onClear={clearFilters}
      onRefresh={refresh}
      busy={busy}
      open={filtersOpen}
      onToggle={() => setFiltersOpen(v => !v)}
      activeCount={billingKind === 'ALL' ? 0 : 1}
    >
      <div className="financial-fields-grid">
        <CampoSelect
          label="Forma de cobrança"
          placeholder=""
          value={billingKind}
          onChange={e => { setBillingKind(e.target.value); setPage(1); }}
          options={[{ value: 'ALL', label: 'Todas' }, ...billingOptions]}
        />
      </div>
    </BuscaContas>

    <FiltroSituacao
      options={statusOptions}
      value={status}
      onChange={value => { setStatus(value); setPage(1); }}
    />

    <ListaCadastros
      label="Lista de planos"
      items={rows}
      loading={loading}
      error={error}
      onRetry={refresh}
      emptyTitle="Nenhum plano encontrado"
      emptyText="Confira a busca ou troque a situação."
      describe={plan => ({
        title: plan.name,
        subtitle: plan.description || (plan.billingKind === 'MONTHLY' ? 'Cobrança mensal' : 'Cobrança por aula'),
        badge: plan.active ? null : { label: 'Inativo' },
        value: formatCurrency(plan.amount),
        note: plan.billingKind === 'MONTHLY' ? `vence dia ${plan.dueDay}` : 'por aula',
      })}
      onOpen={setDetails}
      page={page}
      hasMore={hasMore}
      onPage={setPage}
    />

    {details && <DetalhesCadastro
      title={details.name}
      onClose={() => setDetails(null)}
      fields={[
        ['Valor', `${formatCurrency(details.amount)} ${billingLabel(details.billingKind)}`],
        ['Vencimento', details.dueDay && `Dia ${details.dueDay}`],
        ['Situação', details.active ? 'Ativo' : 'Inativo'],
        ['Descrição', details.description],
      ]}
    >
      {canManage && <>
        <button type="button" className="secondary"
          onClick={() => { setDetails(null); openModal('status', details); }}>
          {details.active ? 'Inativar' : 'Reativar'}
        </button>
        <button type="button"
          onClick={() => { setDetails(null); openModal('edit', details); }}>
          <Pencil size={16} aria-hidden="true"/> Editar
        </button>
      </>}
    </DetalhesCadastro>}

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
        <p>{modal.plan.active ? 'Inativar' : 'Reativar'}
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
