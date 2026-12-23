import React, { useEffect, useRef, useState } from 'react';
import {
  Plus, Search, SlidersHorizontal, RefreshCw,
  Users, Pencil, Wallet, CalendarDays, Trash2, ArrowLeft
} from 'lucide-react';

import service from '../services/associacaoService.js';
import cobrancas from '../services/cobrancaService.js';
import Modal from '../components/Modal.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';
import ModalFinanceiro from '../components/financeiro/ModalFinanceiro.jsx';
import ReceberCobranca, {
  readPendingPayment
} from '../components/financeiro/ReceberCobranca.jsx';

import { hasPermission } from '../utils/permissoes.js';
import {
  moneyToDecimal, formatCurrency, formatDateOnly,
  todayCivil, chargeStatusLabel
} from '../utils/financeiro.js';

import '../components/financeiro/financeiro.css';
import './Associacoes.css';

const days = [
  'Domingo', 'Segunda-feira', 'Terça-feira',
  'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'
];

const dateInput = value => value ? String(value).slice(0, 10) : '';
const decimal = value => moneyToDecimal(value, { allowZero: false });
const optionalMoney = value => value.trim() ? decimal(value) : null;
const moneyInput = value => value == null ? '' : String(value).replace('.', ',');
const clock = minute =>
  `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

function minutes(value, end = false) {
  const [h, m] = value.split(':').map(Number);
  const result = h * 60 + m;
  return end && result === 0 ? 1440 : result;
}

function Field({ label, children }) {
  return <label className="assoc-field">
    <span>{label}</span>
    {children}
  </label>;
}

function Feedback({ children }) {
  return <div className="assoc-error" role="alert">{children}</div>;
}

function Badge({ children, tone = 'neutral' }) {
  return <span className={`assoc-badge ${tone}`}>{children}</span>;
}

function Info({ label, children }) {
  return <div className="assoc-info">
    <small>{label}</small>
    <strong>{children}</strong>
  </div>;
}

function Lookup({ kind, label, value, onChange }) {
  const [open, setOpen] = useState(!value);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  const key = JSON.stringify([kind, query, page, revision]);

  useEffect(() => {
    if (!open) return undefined;

    let disposed = false;

    service[kind]({ search: query, page, status: 'ACTIVE' })
      .then(data => {
        if (!disposed) {
          setResult({ key, data });
          setError('');
        }
      })
      .catch(error => {
        if (!disposed) {
          setResult({ key, data: null });
          setError(error.detail || 'Não foi possível consultar.');
        }
      });

    return () => { disposed = true; };
  }, [open, kind, key, page, query]);

  const loading = open && result?.key !== key;
  const data = result?.key === key ? result.data : null;
  const rows = data?.[kind] || [];

  function submitSearch() {
    setPage(1);
    setQuery(search.trim());
    setRevision(v => v + 1);
  }

  return <div className="assoc-lookup">
    <strong>{label}</strong>

    {value && <div className="assoc-selected">
      <span>{value.name}</span>
      <button type="button" className="secondary"
        onClick={() => setOpen(v => !v)}>
        {open ? 'Fechar busca' : 'Alterar'}
      </button>
    </div>}

    {open && <>
      <div className="assoc-search">
        <input value={search}
          aria-label={`Buscar ${label.toLowerCase()}`}
          placeholder={`Buscar ${label.toLowerCase()}`}
          onChange={e => setSearch(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              submitSearch();
            }
          }} />
        <button type="button" className="secondary" onClick={submitSearch}>
          <Search size={16}/> Buscar
        </button>
      </div>

      {loading ? <p>Carregando...</p> :
        error ? <Feedback>{error}</Feedback> :
        rows.length ? <div className="assoc-options">
          {rows.map(row => <button
            type="button"
            className="secondary"
            key={row.id}
            onClick={() => { onChange(row); setOpen(false); }}
          >
            <span>{row.name}</span>
            {row.plan && <small>{row.plan.name}</small>}
            {row.amount != null && <small>{formatCurrency(row.amount)}</small>}
          </button>)}
        </div> : <p>Nenhum registro encontrado.</p>}

      {data && (page > 1 || data.hasMore) && <PaginacaoLista
        page={page} hasMore={data.hasMore}
        loading={loading} onPageChange={setPage}/>}
    </>}
  </div>;
}

function Editor({ type, row, csrf, onClose, onDone }) {
  const isEdit = Boolean(row);
  const [name, setName] = useState(row?.name || '');
  const [description, setDescription] = useState(row?.description || '');
  const [amount, setAmount] = useState(moneyInput(row?.monthlyAmount ?? row?.amount));
  const [dueDay, setDueDay] = useState(String(row?.dueDay ?? 10));
  const [active, setActive] = useState(row?.active ?? true);
  const [plan, setPlan] = useState(row?.plan || null);
  const [group, setGroup] = useState(row?.group || null);
  const [client, setClient] = useState(row?.client || null);
  const [starts, setStarts] = useState(dateInput(row?.startsOn) || todayCivil());
  const [first, setFirst] = useState(moneyInput(row?.firstMonthAmount));
  const [ends, setEnds] = useState(dateInput(row?.endsOn) || todayCivil());

  const [schedules, setSchedules] = useState(
    row?.schedules?.map(s => ({
      weekDay: String(s.weekDay),
      start: clock(s.startMinute), end: clock(s.endMinute)
    })) || [{ weekDay: '1', start: '18:00', end: '20:00' }]
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const cancelKey = useRef(null);

  const titles = {
    plan: isEdit ? 'Editar plano' : 'Novo plano',
    group: isEdit ? 'Editar grupo' : 'Novo grupo',
    member: isEdit ? 'Editar associado' : 'Novo associado',
    end: 'Encerrar associação',
    cancel: 'Cancelar mensalidade',
  };

  function changeSchedule(index, field, value) {
    setSchedules(rows => rows.map((item, i) =>
      i === index ? { ...item, [field]: value } : item
    ));
  }

  async function save(event) {
    event.preventDefault();

    if (lock.current) return;

    lock.current = true;
    setBusy(true);
    setError('');

    try {
      const version = { expectedUpdatedAt: row?.updatedAt };

      if (type === 'plan') {
        const data = {
          name: name.trim(),
          description: description.trim() || null,
          amount: decimal(amount),
          dueDay: Number(dueDay)
        };

        if (isEdit) await service.updatePlan(
          row.id, { ...data, ...version, active }, csrf
        );
        else await service.createPlan(data, csrf);
      }

      if (type === 'group') {
        if (!plan?.id) throw new Error('Selecione um plano.');

        const data = {
          name: name.trim(),
          description: description.trim() || null,
          planId: plan.id,
          schedules: schedules.map(s => ({
            weekDay: Number(s.weekDay),
            startMinute: minutes(s.start),
            endMinute: minutes(s.end, true),
          }))
        };

        if (isEdit) await service.updateGroup(
          row.id, { ...data, ...version, active }, csrf
        );
        else await service.createGroup(data, csrf);
      }

      if (type === 'member') {
        if (isEdit) {
          await service.updateMember(row.id, {
            ...version,
            monthlyAmount: decimal(amount),
            dueDay: Number(dueDay),
            ...(starts > todayCivil()
              ? { firstMonthAmount: optionalMoney(first) }
              : {})
          }, csrf);
        } else {
          if (!client?.id || !group?.id)
            throw new Error('Selecione o cliente e o grupo.');

          await service.createMember({
            clientId: client.id,
            groupId: group.id,
            startsOn: starts,
            monthlyAmount: optionalMoney(amount),
            firstMonthAmount: optionalMoney(first),
            dueDay: Number(dueDay)
          }, csrf);
        }
      }

      if (type === 'end') {
        await service.endMember(row.id, {
          ...version, endsOn: ends
        }, csrf);
      }

      if (type === 'cancel') {
        if (!cancelKey.current) cancelKey.current = crypto.randomUUID();

        await service.cancelCharge(row.membershipId, row.id, {
          expectedVersion: row.version,
          cancelKey: cancelKey.current,
        }, csrf);
      }

      onDone(type === 'end' || type === 'cancel'
        ? 'Operação concluída.' : 'Registro salvo com sucesso.');

    } catch (error) {
      setError(error.detail || (
        error.status || error instanceof TypeError
          ? 'Não foi possível confirmar a operação. Atualize os dados antes de tentar novamente.'
          : error.message
      ));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <Modal title={titles[type]} onClose={onClose}
    busy={busy} className="assoc-modal" size="large">

    <form onSubmit={save} className="assoc-form">

      {error && <Feedback>{error}</Feedback>}

      <fieldset disabled={busy}>

        {(type === 'plan' || type === 'group') && <>
          <Field label="Nome">
            <input required maxLength={120} value={name}
              onChange={e => setName(e.target.value)}/>
          </Field>

          {type === 'group' && <Lookup
            kind="plans" label="Plano mensal"
            value={plan} onChange={setPlan}/>}

          <Field label="Descrição (opcional)">
            <textarea maxLength={500} value={description}
              onChange={e => setDescription(e.target.value)}/>
          </Field>

          {isEdit && <Field label="Situação">
            <select value={String(active)}
              onChange={e => setActive(e.target.value === 'true')}>
              <option value="true">Ativo</option>
              <option value="false">Inativo</option>
            </select>
          </Field>}
        </>}

        {type === 'member' && <>
          {isEdit ? <div className="assoc-selected">
            <div>
              <strong>{client?.name}</strong>
              <div>{group?.name}</div>
            </div>
          </div> : <>
            <Lookup kind="clients" label="Cliente"
              value={client} onChange={setClient}/>
            <Lookup kind="groups" label="Grupo"
              value={group} onChange={value => {
                setGroup(value);
                setAmount(moneyInput(value.plan?.amount));
                setDueDay(String(value.plan?.dueDay ?? 10));
              }}/>
          </>}

          <Field label="Início da associação">
            <input type="date" required value={starts} disabled={isEdit}
              onChange={e => setStarts(e.target.value)}/>
          </Field>
        </>}

        {(type === 'plan' || type === 'member') && <>
          <div className="assoc-grid">
            <Field label="Mensalidade (R$)">
              <input inputMode="decimal" value={amount}
                required={type === 'plan' || isEdit}
                placeholder="0,00"
                onChange={e => setAmount(e.target.value)}/>
            </Field>

            <Field label="Dia de vencimento">
              <input type="number" min="1" max="31" required value={dueDay}
                onChange={e => setDueDay(e.target.value)}/>
            </Field>
          </div>

          {type === 'member' && (!isEdit || starts > todayCivil()) &&
            <Field label="Valor especial do primeiro mês (opcional)">
              <input inputMode="decimal" value={first}
                placeholder="Manter o valor mensal"
                onChange={e => setFirst(e.target.value)}/>
            </Field>}

          {type === 'member' && isEdit &&
            <p className="assoc-note">
              A alteração não modifica mensalidades já geradas.
            </p>}
        </>}

        {type === 'group' && <>
          <strong>Dias e horários</strong>

          {schedules.map((s, i) =>
            <div className="assoc-schedule" key={i}>
              <Field label="Dia">
                <select value={s.weekDay}
                  onChange={e => changeSchedule(i, 'weekDay', e.target.value)}>
                  {days.map((day, n) =>
                    <option key={day} value={n}>{day}</option>)}
                </select>
              </Field>
              <Field label="Início">
                <input type="time" required value={s.start}
                  onChange={e => changeSchedule(i, 'start', e.target.value)}/>
              </Field>
              <Field label="Fim">
                <input type="time" required value={s.end}
                  onChange={e => changeSchedule(i, 'end', e.target.value)}/>
              </Field>
              <button type="button" className="secondary"
                aria-label={`Remover horário ${i + 1}`}
                disabled={schedules.length === 1}
                onClick={() => setSchedules(rows => rows.filter((_, n) => n !== i))}>
                <Trash2 size={17}/>
              </button>
            </div>
          )}

          <button type="button" className="secondary"
            disabled={schedules.length >= 35}
            onClick={() => setSchedules(rows => [...rows, {
              weekDay: '3', start: '18:00', end: '20:00'
            }])}>
            <Plus size={17}/> Adicionar horário
          </button>
        </>}

        {type === 'end' && <>
          <p>Encerrar a associação de <strong>{row.client?.name}</strong>?</p>
          <Field label="Data de encerramento">
            <input required type="date" min={todayCivil()} value={ends}
              onChange={e => setEnds(e.target.value)}/>
          </Field>
          <div className="assoc-note">
            Mensalidades anteriores serão preservadas.
            Se a data for anterior ao início, a adesão será cancelada.
          </div>
        </>}

        {type === 'cancel' && <>
          <p>Deseja cancelar esta mensalidade?</p>
          <div className="assoc-selected">
            <strong>{row.client?.name}</strong>
            <strong>{formatCurrency(row.amount)}</strong>
          </div>
          <p className="assoc-note">
            A mensalidade não será gerada novamente.
            Cobranças com histórico de recebimentos não podem ser canceladas.
          </p>
        </>}

      </fieldset>

      <div className="assoc-actions">
        <button type="button" className="secondary" disabled={busy}
          onClick={onClose}>Voltar</button>
        <button type="submit" disabled={busy}
          className={['end', 'cancel'].includes(type) ? 'assoc-danger' : 'assoc-primary'}>
          {busy ? 'Processando...' :
            type === 'end' ? 'Confirmar encerramento' :
            type === 'cancel' ? 'Confirmar cancelamento' : 'Salvar'}
        </button>
      </div>
    </form>
  </Modal>;
}

const statusOptions = {
  members: [
    ['ALL', 'Todas'], ['ACTIVE', 'Ativas'],
    ['SCHEDULED', 'Agendadas'], ['ENDED', 'Encerradas']
  ],
  groups: [
    ['ALL', 'Todos'], ['ACTIVE', 'Ativos'], ['INACTIVE', 'Inativos']
  ],
  plans: [
    ['ALL', 'Todos'], ['ACTIVE', 'Ativos'], ['INACTIVE', 'Inativos']
  ],
  charges: [
    ['ALL', 'Todas'], ['OPEN', 'Em aberto'],
    ['OVERDUE', 'Vencidas'], ['PARTIAL', 'Pagamento parcial'],
    ['PAID', 'Quitadas'], ['CANCELED', 'Canceladas']
  ]
};

const emptyFilter = { search: '', status: 'ALL', from: '', to: '' };

export default function Associacoes({ user, csrf }) {
  const canManage = hasPermission(user, 'associations.manage');
  const canCharges = hasPermission(user, 'charges.read');
  const canReceive = canCharges && hasPermission(user, 'payments.receive');
  const canCancel = canManage && canCharges && hasPermission(user, 'charges.cancel');
  const canReadCash = hasPermission(user, 'cash.read') || hasPermission(user, 'cash.read.all');

  const [screen, setScreen] = useState('members');
  const [scope, setScope] = useState(null);
  const [filtersVisible, setFiltersVisible] = useState(false);
  const [draft, setDraft] = useState(emptyFilter);
  const [filters, setFilters] = useState(emptyFilter);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [summary, setSummary] = useState(null);
  const [message, setMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [modal, setModal] = useState(null);
  const [receiving, setReceiving] = useState(false);
  const [receive, setReceive] = useState(null);
  const [pending, setPending] = useState(() => Boolean(readPendingPayment(user)));

  const refresh = () => setRevision(v => v + 1);
  const key = JSON.stringify([screen, scope?.id, page, filters, revision]);
  const current = result?.key === key ? result : null;
  const rows = current?.data?.[screen] || [];
  const loading = !current;

  useEffect(() => {
    let disposed = false;

    const params = {
      page, search: filters.search, status: filters.status
    };

    const task = screen === 'charges'
      ? scope
        ? service.memberCharges(scope.id, { page })
        : cobrancas.list({
          ...params, category: 'MEMBERSHIP',
          from: filters.from, to: filters.to
        })
      : service[screen](params);

    task.then(data => {
      if (!disposed) setResult({ key, data });
    }).catch(error => {
      if (!disposed) setResult({
        key, error: error.detail || 'Não foi possível consultar os registros.'
      });
    });

    return () => { disposed = true; };
  }, [key]);

  const summaryKey = JSON.stringify([
    screen, scope?.id, filters.search, filters.from, filters.to, revision
  ]);

  useEffect(() => {
    let disposed = false;

    if (screen === 'charges' && !scope && canCharges) {
      cobrancas.summary({
        category: 'MEMBERSHIP',
        search: filters.search, from: filters.from, to: filters.to
      }).then(response => {
        if (!disposed) setSummary({ key: summaryKey, data: response.summary });
      }).catch(() => {
        if (!disposed) setSummary({ key: summaryKey, error: true });
      });
    }

    return () => { disposed = true; };
  }, [summaryKey, canCharges]);

  function navigate(next, member = null) {
    setScreen(next);
    setScope(member);
    setDraft(emptyFilter);
    setFilters(emptyFilter);
    setFiltersVisible(false);
    setPage(1);
    setMessage('');
    setActionError('');
  }

  function applyFilters(event) {
    event.preventDefault();
    setPage(1);
    setFilters({ ...draft, search: draft.search.trim() });
    refresh();
  }

  function clearFilters() {
    setPage(1);
    setDraft(emptyFilter);
    setFilters(emptyFilter);
    refresh();
  }

  function done(text) {
    setModal(null);
    setMessage(text);
    setActionError('');
    refresh();
  }

  async function openReceipt(charge) {
    if (receiving || receive) return;
    setReceiving(true);
    setActionError('');

    try {
      if (readPendingPayment(user)) {
        setReceive([]);
        return;
      }

      const response = await cobrancas.get(charge.id);
      const latest = response.charge;

      if (latest.status !== 'ACTIVE' || latest.outstandingAmount === '0.00') {
        refresh();
        setActionError('Esta mensalidade não possui saldo disponível.');
        return;
      }

      setReceive([latest]);

    } catch (error) {
      setActionError(error.detail || 'Não foi possível consultar a mensalidade.');
    } finally {
      setReceiving(false);
    }
  }

  function closeReceipt() {
    setReceive(null);
    setPending(Boolean(readPendingPayment(user)));
    refresh();
  }

  const add = {
    members: ['Novo associado', 'member'],
    groups: ['Novo grupo', 'group'],
    plans: ['Novo plano', 'plan'],
  }[screen];

  const filtered = Boolean(filters.status !== 'ALL' || filters.from || filters.to);
  const indicators = summary?.key === summaryKey ? summary.data : null;

  return <div className="assoc-page">

    <div className="assoc-tabs" aria-label="Associações">
      <button type="button" className={screen === 'members' ? 'active' : ''}
        onClick={() => navigate('members')}>Associados</button>

      <button type="button" className={['groups', 'plans'].includes(screen) ? 'active' : ''}
        onClick={() => navigate('groups')}>Grupos e planos</button>

      {canCharges && <button type="button" className={screen === 'charges' ? 'active' : ''}
        onClick={() => navigate('charges')}>Mensalidades</button>}
    </div>

    {['groups', 'plans'].includes(screen) &&
      <div className="assoc-subtabs">
        <button type="button" className={screen === 'groups' ? 'assoc-primary' : 'secondary'}
          onClick={() => navigate('groups')}>Grupos</button>
        <button type="button" className={screen === 'plans' ? 'assoc-primary' : 'secondary'}
          onClick={() => navigate('plans')}>Planos mensais</button>
      </div>}

    {message && <div className="assoc-success" role="status">{message}</div>}
    {actionError && <Feedback>{actionError}</Feedback>}

    {pending && canReceive &&
      <div className="assoc-note">
        Existe um recebimento pendente de confirmação.
        <button type="button" className="secondary" onClick={() => setReceive([])}>
          Retomar recebimento
        </button>
      </div>}

    <div className="assoc-toolbar">

      {scope && <button type="button" className="secondary"
        onClick={() => navigate('members')}>
        <ArrowLeft size={17}/> Associados
      </button>}

      <button type="button" className="secondary" onClick={refresh}>
        <RefreshCw size={17}/> Atualizar
      </button>

      {canManage && add && <button type="button" className="assoc-primary"
        onClick={() => setModal({ type: add[1] })}>
        <Plus size={19}/> {add[0]}
      </button>}
    </div>

    {scope ? <div className="assoc-selected">
      <div><strong>{scope.client?.name}</strong><div>{scope.group?.name}</div></div>
      <button type="button" className="secondary"
        onClick={() => navigate('charges')}>Ver todas</button>
    </div> :

      <form className="assoc-filter-card" onSubmit={applyFilters}>

        <div className="assoc-filter-bar">

          <input aria-label="Buscar registro" placeholder={
            screen === 'members' || screen === 'charges'
              ? 'Buscar cliente...' : 'Buscar pelo nome...'
          } value={draft.search}
            onChange={e => setDraft({ ...draft, search: e.target.value })}/>

          <button type="submit" className="assoc-primary">
            <Search size={18}/> Buscar
          </button>

          <button type="button" className="secondary"
            aria-expanded={filtersVisible}
            onClick={() => setFiltersVisible(v => !v)}>
            <SlidersHorizontal size={18}/> Filtros{filtered ? ' •' : ''}
          </button>

        </div>

        {filtersVisible && <div className="assoc-filters">
          <Field label="Situação">
            <select value={draft.status}
              onChange={e => setDraft({ ...draft, status: e.target.value })}>
              {statusOptions[screen].map(([value, label]) =>
                <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>

          {screen === 'charges' && <>
            <Field label="Competência inicial">
              <input type="date" value={draft.from}
                onChange={e => setDraft({ ...draft, from: e.target.value })}/>
            </Field>
            <Field label="Competência final">
              <input type="date" value={draft.to}
                onChange={e => setDraft({ ...draft, to: e.target.value })}/>
            </Field>
          </>}

          <div className="assoc-actions">
            <button type="button" className="secondary" onClick={clearFilters}>Limpar</button>
            <button type="submit" className="assoc-primary">Aplicar filtros</button>
          </div>
        </div>}
      </form>}

    {screen === 'charges' && !scope && <>
      {indicators ? <>
        <small className="assoc-muted">Resumo do período, independentemente da situação selecionada.</small>
        <div className="assoc-indicators">
          <Info label="Em aberto">{indicators.openCount}</Info>
          <Info label="Vencidas">{indicators.overdueCount}</Info>
          <Info label="Total a receber">{formatCurrency(indicators.outstandingAmount)}</Info>
          <Info label="Valor recebido">{formatCurrency(indicators.paidAmount)}</Info>
        </div>
      </> : summary?.key === summaryKey && summary.error &&
        <Feedback>Não foi possível consultar o resumo financeiro.</Feedback>}
    </>}

    {loading ? <div className="assoc-empty">Carregando...</div> :
      current.error ? <Feedback>{current.error}</Feedback> :
      !rows.length ? <div className="assoc-empty">
        Nenhum registro encontrado.
      </div> :

      <div className="assoc-list">
        {rows.map(row => <article className="assoc-card" key={row.id}>

          {screen === 'members' && <>
            <header>
              <div>
                <h3>{row.client?.name}</h3>
                <small>{row.group?.name} · {row.plan?.name}</small>
              </div>
              <Badge tone={row.status === 'ACTIVE' ? 'green' :
                row.status === 'SCHEDULED' ? 'yellow' : 'neutral'}>
                {row.canceledBeforeStart ? 'Adesão cancelada' :
                  { ACTIVE: 'Ativa', SCHEDULED: 'Agendada', ENDED: 'Encerrada' }[row.status]}
              </Badge>
            </header>

            <div className="assoc-details">
              <Info label="Mensalidade">{formatCurrency(row.monthlyAmount)}</Info>
              <Info label="Vencimento">Dia {row.dueDay}</Info>
              <Info label="Início">{formatDateOnly(row.startsOn)}</Info>
              {row.endsOn && <Info label="Término">{formatDateOnly(row.endsOn)}</Info>}
            </div>

            <div className="assoc-actions">
              {canCharges && <button type="button" className="assoc-primary"
                onClick={() => navigate('charges', row)}>
                <Wallet size={16}/> Mensalidades
              </button>}

              {canManage && row.status !== 'ENDED' &&
                (!row.endsOn || dateInput(row.endsOn) > todayCivil()) &&
                <button type="button" className="secondary"
                  onClick={() => setModal({ type: 'member', row })}>
                  <Pencil size={15}/> Editar
                </button>}

              {canManage && row.status !== 'ENDED' &&
                <button type="button" className="assoc-danger-outline"
                  onClick={() => setModal({ type: 'end', row })}>Encerrar</button>}
            </div>
          </>}

          {screen === 'plans' && <>
            <header>
              <div>
                <h3>{row.name}</h3>
                {row.description && <small>{row.description}</small>}
              </div>
              <Badge tone={row.active ? 'green' : 'neutral'}>{row.active ? 'Ativo' : 'Inativo'}</Badge>
            </header>
            <div className="assoc-details">
              <Info label="Mensalidade">{formatCurrency(row.amount)}</Info>
              <Info label="Vencimento">Dia {row.dueDay}</Info>
            </div>

            {canManage && <div className="assoc-actions">
              <button type="button" className="secondary"
                onClick={() => setModal({ type: 'plan', row })}>
                <Pencil size={16}/> Editar
              </button>
            </div>}
          </>}

          {screen === 'groups' && <>
            <header>
              <div><h3>{row.name}</h3><small>{row.plan?.name}</small></div>
              <Badge tone={row.active ? 'green' : 'neutral'}>{row.active ? 'Ativo' : 'Inativo'}</Badge>
            </header>

            <div className="assoc-details">
              <Info label="Mensalidade">{formatCurrency(row.plan?.amount)}</Info>
              <Info label="Vencimento">Dia {row.plan?.dueDay}</Info>
            </div>

            <div className="assoc-hours">
              {(row.schedules || []).map((s, i) =>
                <div key={i}><CalendarDays size={15}/>
                  {days[s.weekDay]} · {clock(s.startMinute)}–{clock(s.endMinute)}
                </div>)}
            </div>

            {canManage && <div className="assoc-actions">
              <button type="button" className="secondary"
                onClick={() => setModal({ type: 'group', row })}>
                <Pencil size={16}/> Editar
              </button>
            </div>}
          </>}

          {screen === 'charges' && <>
            <header>
              <div>
                <h3>{row.client?.name}</h3>
                <small>{row.description}</small>
              </div>
              <Badge tone={row.financialStatus === 'PAID' ? 'green' :
                row.financialStatus === 'CANCELED' || row.isOverdue ? 'red' : 'yellow'}>
                {chargeStatusLabel[row.financialStatus] || row.financialStatus}
              </Badge>
            </header>

            <div className="assoc-details">
              <Info label="Competência">{formatDateOnly(row.competenceDate).slice(3)}</Info>
              <Info label="Vencimento">{formatDateOnly(row.dueDate)}</Info>
              <Info label="Valor">{formatCurrency(row.amount)}</Info>
              <Info label="Recebido">{formatCurrency(row.paidAmount)}</Info>
              <Info label="Saldo">{formatCurrency(row.outstandingAmount)}</Info>
            </div>

            <div className="assoc-actions">
              {canReceive && row.status === 'ACTIVE' &&
                row.outstandingAmount !== '0.00' &&
                <button type="button" className="assoc-primary"
                  disabled={receiving}
                  onClick={() => openReceipt(row)}>
                  <Wallet size={17}/> Receber
                </button>}

              {canCancel && row.status === 'ACTIVE' &&
                !row.hasPaymentHistory && row.paidAmount === '0.00' &&
                (scope?.id || row.origin?.membershipId) &&
                <button type="button" className="assoc-danger-outline"
                  onClick={() => setModal({
                    type: 'cancel',
                    row: { ...row, membershipId: scope?.id || row.origin.membershipId }
                  })}>Cancelar mensalidade</button>}
            </div>
          </>}

        </article>)}
      </div>}

    {current?.data && (page > 1 || current.data.hasMore) &&
      <PaginacaoLista page={page} hasMore={current.data.hasMore}
        loading={loading} onPageChange={setPage}/>}

    {modal && canManage && <Editor
      key={`${modal.type}-${modal.row?.id || 'new'}`}
      type={modal.type} row={modal.row} csrf={csrf}
      onClose={() => setModal(null)} onDone={done}/>}

    {receive !== null && canReceive &&
      <ModalFinanceiro label="Receber mensalidade" locked onClose={() => {}}>
        <ReceberCobranca
          user={user} csrf={csrf} charges={receive}
          canReadCash={canReadCash}
          canReadClients={hasPermission(user, 'clients.read')}
          onClose={closeReceipt}
          onResult={(_, success) => {
            refresh();
            if (success) {
              closeReceipt();
              setMessage('Recebimento confirmado.');
            }
          }}/>
      </ModalFinanceiro>}

  </div>;
}
