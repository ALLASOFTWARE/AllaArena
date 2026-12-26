import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Pencil, Plus, RefreshCw, Search, Trash2, Wallet
} from 'lucide-react';

import service from '../services/associacaoService.js';
import cobrancas from '../services/cobrancaService.js';
import Modal from '../components/Modal.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';
import CampoInput from '../components/CampoInput.jsx';
import ListaCadastros, {
  Abas, DetalhesCadastro
} from '../components/cadastros/ListaCadastros.jsx';
import DetalhesCobranca from '../components/financeiro/DetalhesCobranca.jsx';
import ListaContas, {
  BuscaContas, FiltroSituacao, ResumoContas
} from '../components/financeiro/ListaContas.jsx';
import ModalFinanceiro from '../components/financeiro/ModalFinanceiro.jsx';
import ReceberCobranca, {
  readPendingPayment
} from '../components/financeiro/ReceberCobranca.jsx';

import { hasPermission } from '../utils/permissoes.js';
import {
  moneyToDecimal, formatCurrency, formatDateOnly,
  todayCivil
} from '../utils/financeiro.js';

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

const shortDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const hours = s => `${clock(s.startMinute)} às ${clock(s.endMinute)}`;

// "Seg e Qua, 19:00 às 21:00" quando todos os dias têm o mesmo horário.
function scheduleText(schedules = []) {
  const same = schedules.every(s => hours(s) === hours(schedules[0]));
  if (!schedules.length) return 'Sem horários';
  if (!same) return schedules.map(s => `${shortDays[s.weekDay]} ${hours(s)}`).join(' · ');
  const names = schedules.map(s => shortDays[s.weekDay]);
  return `${names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names.at(-1)}` : names[0]}, ${hours(schedules[0])}`;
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

      onDone({
        plan: 'Plano salvo.',
        group: 'Grupo salvo.',
        member: isEdit ? 'Associado atualizado.' : `${client?.name} agora é associado.`,
        end: 'Associação encerrada.',
        cancel: 'Mensalidade cancelada.',
      }[type], type === 'member' && !isEdit
        ? (starts > todayCivil() ? 'SCHEDULED' : 'ACTIVE') : null);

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
          className={['end', 'cancel'].includes(type) ? 'assoc-danger' : undefined}>
          {busy ? 'Processando...' :
            type === 'end' ? 'Confirmar encerramento' :
            type === 'cancel' ? 'Confirmar cancelamento' : 'Salvar'}
        </button>
      </div>
    </form>
  </Modal>;
}

const tabs = [
  { value: 'members', label: 'Associados' },
  { value: 'charges', label: 'Mensalidades' },
  { value: 'groups', label: 'Grupos' },
  { value: 'plans', label: 'Planos' },
];

const recordStatus = [
  { value: 'ACTIVE', label: 'Ativos' },
  { value: 'INACTIVE', label: 'Inativos' },
  { value: 'ALL', label: 'Todos' },
];

const statusOptions = {
  members: [
    { value: 'ACTIVE', label: 'Ativos' },
    { value: 'SCHEDULED', label: 'Vão começar' },
    { value: 'ENDED', label: 'Encerrados' },
    { value: 'ALL', label: 'Todos' },
  ],
  groups: recordStatus,
  plans: recordStatus,
  charges: [
    { value: 'OPEN', label: 'Em aberto', countKey: 'openCount' },
    { value: 'OVERDUE', label: 'Vencidas', countKey: 'overdueCount' },
    { value: 'PARTIAL', label: 'Parciais', countKey: 'partialCount' },
    { value: 'PAID', label: 'Quitadas', countKey: 'paidCount' },
    { value: 'CANCELED', label: 'Canceladas', countKey: 'canceledCount' },
    { value: 'ALL', label: 'Todas', countKey: 'totalCount' },
  ],
};

const addLabels = {
  members: ['Novo associado', 'member'],
  groups: ['Novo grupo', 'group'],
  plans: ['Novo plano', 'plan'],
};

const emptyTexts = {
  members: ['Nenhum associado encontrado', 'Troque a situação ou cadastre um associado.'],
  groups: ['Nenhum grupo encontrado', 'Cada grupo tem um plano e os dias de uso.'],
  plans: ['Nenhum plano encontrado', 'O plano define a mensalidade e o vencimento.'],
};

// Cada tela abre no que está em andamento; as outras situações ficam a um toque.
const initialFilter = screen => ({
  search: '', status: screen === 'charges' ? 'OPEN' : 'ACTIVE', from: '', to: ''
});

const competence = charge => formatDateOnly(charge.competenceDate).slice(3);

function memberBadge(row) {
  if (row.canceledBeforeStart) return { label: 'Adesão cancelada' };
  if (row.status === 'ENDED') return { label: 'Encerrado' };
  if (row.status === 'SCHEDULED') return { label: `Começa em ${formatDateOnly(row.startsOn)}`, tone: 'info' };
  if (row.endsOn) return { label: `Termina em ${formatDateOnly(row.endsOn)}`, tone: 'warning' };
  return null;
}

export default function Associacoes({ user, csrf }) {
  const canManage = hasPermission(user, 'associations.manage');
  const canCharges = hasPermission(user, 'charges.read');
  const canReceive = canCharges && hasPermission(user, 'payments.receive');
  const canCancel = canManage && canCharges && hasPermission(user, 'charges.cancel');
  const canReadCash = hasPermission(user, 'cash.read') || hasPermission(user, 'cash.read.all');

  const [screen, setScreen] = useState('members');
  const [scope, setScope] = useState(null);
  const [filtersVisible, setFiltersVisible] = useState(false);
  const [draft, setDraft] = useState(() => initialFilter('members'));
  const [filters, setFilters] = useState(() => initialFilter('members'));
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [summary, setSummary] = useState(null);
  const [message, setMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [modal, setModal] = useState(null);
  const [details, setDetails] = useState(null);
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
    setDraft(initialFilter(next));
    setFilters(initialFilter(next));
    setFiltersVisible(false);
    setDetails(null);
    setPage(1);
    setMessage('');
    setActionError('');
  }

  function applyFilters(event) {
    event.preventDefault();
    setPage(1);
    setFilters({ ...draft, search: draft.search.trim() });
    setFiltersVisible(false);
    refresh();
  }

  function clearFilters() {
    setPage(1);
    setDraft(initialFilter(screen));
    setFilters(initialFilter(screen));
    setFiltersVisible(false);
    refresh();
  }

  // Os botões de situação valem na hora e não descartam o texto digitado.
  function changeStatus(status) {
    setPage(1);
    setDraft(current => ({ ...current, status }));
    setFilters(current => ({ ...current, status }));
  }

  function changeDraft(event) {
    const { name, value } = event.target;
    setDraft(current => ({ ...current, [name]: value }));
  }

  function done(text, nextStatus) {
    // O novo associado precisa aparecer na lista, mesmo que comece depois.
    if (nextStatus) {
      const next = { ...initialFilter('members'), status: nextStatus };
      setDraft(next);
      setFilters(next);
      setPage(1);
    }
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

  const summaryReady = summary?.key === summaryKey;
  const indicators = summaryReady ? summary.data : null;
  const showsSummary = screen === 'charges' && !scope;
  const add = addLabels[screen];

  const canEdit = member => canManage && member.status !== 'ENDED' &&
    (!member.endsOn || dateInput(member.endsOn) > todayCivil());

  const canAct = charge => canReceive && charge.status === 'ACTIVE' &&
    charge.outstandingAmount !== '0.00';

  const canCancelCharge = charge => canCancel && charge.status === 'ACTIVE' &&
    !charge.hasPaymentHistory && charge.paidAmount === '0.00' &&
    Boolean(scope?.id || charge.origin?.membershipId);

  function edit(type, row) {
    setDetails(null);
    setMessage('');
    setModal({ type, row });
  }

  const describe = {
    members: row => ({
      title: row.client?.name,
      subtitle: row.group?.name,
      badge: memberBadge(row),
      value: formatCurrency(row.monthlyAmount),
      note: `vence dia ${row.dueDay}`,
      action: canCharges ? {
        label: 'Mensalidades', icon: Wallet, onClick: () => navigate('charges', row)
      } : null,
    }),
    groups: row => ({
      title: row.name,
      subtitle: scheduleText(row.schedules),
      badge: row.active ? null : { label: 'Inativo' },
      value: formatCurrency(row.plan?.amount),
      note: row.plan?.name,
    }),
    plans: row => ({
      title: row.name,
      subtitle: row.description || 'Mensalidade',
      badge: row.active ? null : { label: 'Inativo' },
      value: formatCurrency(row.amount),
      note: `vence dia ${row.dueDay}`,
    }),
  }[screen];

  return <div className="record-page assoc-page">

    {scope ? <>
      <div className="record-back">
        <button type="button" onClick={() => navigate('members')}>
          <ArrowLeft size={18} aria-hidden="true"/> Todos os associados
        </button>
        <div>
          <button type="button" className="secondary bill-icon-button"
            aria-label="Atualizar" onClick={refresh}>
            <RefreshCw size={17}/>
          </button>
        </div>
      </div>
      <div className="record-heading">
        <h2>{scope.client?.name}</h2>
        <p>{scope.group?.name} · {formatCurrency(scope.monthlyAmount)} por mês, vence dia {scope.dueDay}</p>
      </div>
    </> : <div className="bill-toolbar">
      <Abas label="Associações" value={screen} onChange={next => navigate(next)}
        tabs={canCharges ? tabs : tabs.filter(tab => tab.value !== 'charges')}/>
      {canManage && add && <div className="bill-toolbar-actions">
        <button type="button" onClick={() => edit(add[1])}>
          <Plus size={18} aria-hidden="true"/> {add[0]}
        </button>
      </div>}
    </div>}

    {message && <div className="financial-feedback success" role="status">{message}</div>}
    {actionError && <div className="financial-feedback error" role="alert">{actionError}</div>}

    {pending && canReceive &&
      <div className="record-pending">
        <span>Existe um recebimento pendente de confirmação.</span>
        <button type="button" className="secondary" onClick={() => setReceive([])}>
          Retomar recebimento
        </button>
      </div>}

    {showsSummary && <ResumoContas
      label="Mensalidades a receber"
      amount={indicators?.outstandingAmount}
      overdueAmount={indicators?.overdueAmount}
      loading={!summaryReady}
      error={summaryReady && summary.error ? 'O resumo não carregou.' : ''}
    />}

    {!scope && <>
      <BuscaContas
        placeholder={['members', 'charges'].includes(screen) ? 'Buscar cliente' : 'Buscar pelo nome'}
        value={draft.search}
        onChange={changeDraft}
        onSubmit={applyFilters}
        onClear={clearFilters}
        onRefresh={refresh}
        open={filtersVisible}
        onToggle={screen === 'charges' ? () => setFiltersVisible(v => !v) : undefined}
        activeCount={[filters.from, filters.to].filter(Boolean).length}
      >
        <div className="financial-fields-grid">
          <CampoInput label="Competência inicial" name="from" type="date" value={draft.from} onChange={changeDraft}/>
          <CampoInput label="Competência final" name="to" type="date" value={draft.to} onChange={changeDraft}/>
        </div>
      </BuscaContas>
      <FiltroSituacao
        options={statusOptions[screen].map(({ countKey, ...option }) => ({
          ...option, count: countKey ? indicators?.[countKey] : undefined
        }))}
        value={filters.status}
        onChange={changeStatus}
      />
    </>}

    {screen === 'charges' ? <ListaContas
      label="Lista de mensalidades"
      items={rows}
      loading={loading}
      error={Boolean(current?.error)}
      emptyTitle={scope ? 'Nenhuma mensalidade gerada' : 'Nenhuma mensalidade encontrada'}
      emptyText={scope ? 'As mensalidades aparecem aqui quando são geradas.' : 'Troque a situação ou ajuste os filtros.'}
      describe={charge => scope
        ? { title: `Mensalidade de ${competence(charge)}`, subtitle: charge.cancelReason || charge.description }
        : { title: charge.client?.name || 'Sem cliente', subtitle: `${charge.description} · ${competence(charge)}` }}
      settledLabel="recebido"
      actionLabel="Receber"
      canAct={canAct}
      onAction={openReceipt}
      onDetails={setDetails}
      disabled={receiving || receive !== null}
      page={page}
      hasMore={Boolean(current?.data?.hasMore)}
      onPage={setPage}
    /> : <ListaCadastros
      label={`Lista de ${tabs.find(tab => tab.value === screen).label.toLowerCase()}`}
      items={rows}
      loading={loading}
      error={current?.error}
      onRetry={refresh}
      emptyTitle={emptyTexts[screen][0]}
      emptyText={emptyTexts[screen][1]}
      describe={describe}
      onOpen={setDetails}
      page={page}
      hasMore={Boolean(current?.data?.hasMore)}
      onPage={setPage}
    />}

    {details && screen === 'charges' &&
      <ModalFinanceiro label="Detalhes da mensalidade" onClose={() => setDetails(null)}>
        <DetalhesCobranca
          charge={{ ...details, client: details.client || scope?.client }}
          onClose={() => setDetails(null)}
          onCancel={canCancelCharge(details) ? () => edit('cancel', {
            ...details,
            client: details.client || scope?.client,
            membershipId: scope?.id || details.origin.membershipId
          }) : undefined}
          onReceive={canAct(details) && !receiving ? () => {
            setDetails(null);
            openReceipt(details);
          } : undefined}
        />
      </ModalFinanceiro>}

    {details && screen === 'members' && <DetalhesCadastro
      title={details.client?.name}
      onClose={() => setDetails(null)}
      fields={[
        ['Grupo', details.group?.name],
        ['Plano', details.plan?.name],
        ['Mensalidade', formatCurrency(details.monthlyAmount)],
        ['Vencimento', `Dia ${details.dueDay}`],
        ['Primeiro mês', details.firstMonthAmount && formatCurrency(details.firstMonthAmount)],
        ['Início', formatDateOnly(details.startsOn)],
        ['Término', details.endsOn && formatDateOnly(details.endsOn)],
        ['Situação', memberBadge(details)?.label ?? 'Ativo'],
      ]}
    >
      {canManage && details.status !== 'ENDED' && <button type="button" className="record-danger"
        onClick={() => edit('end', details)}>Encerrar</button>}
      {canEdit(details) && <button type="button" className="secondary"
        onClick={() => edit('member', details)}><Pencil size={16} aria-hidden="true"/> Editar</button>}
      {canCharges && <button type="button" onClick={() => navigate('charges', details)}>
        <Wallet size={16} aria-hidden="true"/> Mensalidades
      </button>}
    </DetalhesCadastro>}

    {details && screen === 'groups' && <DetalhesCadastro
      title={details.name}
      onClose={() => setDetails(null)}
      fields={[
        ['Plano', details.plan?.name],
        ['Mensalidade', formatCurrency(details.plan?.amount)],
        ['Vencimento', `Dia ${details.plan?.dueDay}`],
        ['Situação', details.active ? 'Ativo' : 'Inativo'],
        ['Horários', <ul className="assoc-hours">
          {(details.schedules || []).map((s, i) => <li key={i}>{days[s.weekDay]}, {hours(s)}</li>)}
        </ul>],
        ['Descrição', details.description],
      ]}
    >
      {canManage && <button type="button" onClick={() => edit('group', details)}>
        <Pencil size={16} aria-hidden="true"/> Editar
      </button>}
    </DetalhesCadastro>}

    {details && screen === 'plans' && <DetalhesCadastro
      title={details.name}
      onClose={() => setDetails(null)}
      fields={[
        ['Mensalidade', formatCurrency(details.amount)],
        ['Vencimento', `Dia ${details.dueDay}`],
        ['Situação', details.active ? 'Ativo' : 'Inativo'],
        ['Descrição', details.description],
      ]}
    >
      {canManage && <button type="button" onClick={() => edit('plan', details)}>
        <Pencil size={16} aria-hidden="true"/> Editar
      </button>}
    </DetalhesCadastro>}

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
