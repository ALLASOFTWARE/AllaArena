import React, { useEffect, useRef, useState } from 'react';

import {
  Plus, Search, RefreshCw, SlidersHorizontal,
  Pencil, Phone, UserRound, Power,
} from 'lucide-react';

import AulaPlanos from './AulaPlanos.jsx';
import AulaTurmas from './AulaTurmas.jsx';
import AulaMatriculas from './AulaMatriculas.jsx';
import Modal from '../components/Modal.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';
import service from '../services/aulaService.js';

import { hasPermission } from '../utils/permissoes.js';
import { financialError } from '../utils/financeiro.js';

import '../components/financeiro/financeiro.css';
import './Aulas.css';

function TeacherForm({ teacher, busy, error, onSave, onClose }) {
  const [name, setName] = useState(teacher?.name ?? '');
  const [phone, setPhone] = useState(teacher?.phone ?? '');
  const [note, setNote] = useState(teacher?.note ?? '');

  return <Modal
    title={teacher ? 'Editar professor' : 'Novo professor'}
    busy={busy}
    onClose={onClose}
  >
    <form className="lessons-form" onSubmit={event => {
      event.preventDefault();

      if (!busy && name.trim()) {
        onSave({
          name: name.trim(),
          phone: phone.trim() || null,
          note: note.trim() || null,
        });
      }
    }}>
      <label>
        Nome
        <input
          value={name}
          maxLength={200}
          required
          disabled={busy}
          onChange={e => setName(e.target.value)}
          placeholder="Nome do professor"
        />
      </label>

      <label>
        Telefone (opcional)
        <input
          type="tel"
          value={phone}
          maxLength={25}
          disabled={busy}
          onChange={e => setPhone(e.target.value)}
          placeholder="(00) 00000-0000"
        />
      </label>

      <label>
        Observações (opcional)
        <textarea
          value={note}
          maxLength={500}
          rows={3}
          disabled={busy}
          onChange={e => setNote(e.target.value)}
        />
      </label>

      {error && <p className="financial-feedback error" role="alert">
        {error}
      </p>}

      <div className="lessons-actions">
        <button type="button" className="secondary"
          disabled={busy} onClick={onClose}>
          Cancelar
        </button>

        <button type="submit" disabled={busy || !name.trim()}>
          {busy ? 'Salvando...' : 'Salvar professor'}
        </button>
      </div>
    </form>
  </Modal>;
}

function TeacherCard({ teacher, canManage, busy, onEdit, onStatus }) {
  return <article className="lessons-card">
    <div className="lessons-card-header">
      <div className="lessons-avatar">
        <UserRound size={21}/>
      </div>

      <div className="lessons-card-name">
        <h3>{teacher.name}</h3>
        <span className={
          'lessons-status ' + (teacher.active ? 'active' : 'inactive')
        }>
          {teacher.active ? 'Ativo' : 'Inativo'}
        </span>
      </div>
    </div>

    {teacher.phone && <div className="lessons-phone">
      <Phone size={16}/>
      {teacher.phone}
    </div>}

    {teacher.note && <p className="lessons-note">
      {teacher.note}
    </p>}

    {canManage && <div className="lessons-card-actions">
      <button type="button" className="secondary"
        disabled={busy} onClick={() => onEdit(teacher)}>
        <Pencil size={16}/> Editar
      </button>

      <button type="button" className="secondary"
        disabled={busy} onClick={() => onStatus(teacher)}>
        <Power size={16}/>
        {teacher.active ? 'Inativar' : 'Reativar'}
      </button>
    </div>}
  </article>;
}

function Professores({ user, csrf }) {
  const canManage = hasPermission(user, 'lessons.manage');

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

    service.teachers({ search, status, page })
      .then(result => {
        if (!active) return;
        setRows(result.teachers);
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

  function openModal(kind, teacher = null) {
    if (busy || !canManage) return;

    setModalError('');
    setFeedback('');
    setModal({ kind, teacher });
  }

  function closeModal() {
    if (!busy) setModal(null);
  }

  async function save(data) {
    if (executing.current || !canManage || !modal) return;

    executing.current = true;
    setBusy(true);
    setModalError('');
    setFeedback('');

    try {
      const teacher = modal.teacher;

      if (modal.kind === 'status') {
        await service.updateTeacher(teacher.id, {
          name: teacher.name,
          phone: teacher.phone,
          note: teacher.note,
          active: !teacher.active,
          expectedVersion: teacher.version,
        }, csrf);
      } else if (teacher) {
        await service.updateTeacher(teacher.id, {
          ...data,
          active: teacher.active,
          expectedVersion: teacher.version,
        }, csrf);
      } else {
        await service.createTeacher(data, csrf);
        setDraft('');
        setSearch('');
        setStatus('ACTIVE');
      }

      setModal(null);
      setPage(1);
      setFeedback('Professor atualizado com sucesso.');
      refresh();

    } catch (err) {
      setModalError(financialError(err));
    } finally {
      executing.current = false;
      setBusy(false);
    }
  }

  function clearFilters() {
    setDraft('');
    setSearch('');
    setStatus('ACTIVE');
    setPage(1);
    refresh();
  }

  return <div className="lessons-page">
    {feedback && <p className="financial-feedback success" role="status">
      {feedback}
    </p>}

    {error && <p className="financial-feedback error" role="alert">
      {error}
    </p>}

    <div className="lessons-toolbar">
      <h2>Professores</h2>

      <div className="lessons-toolbar-actions">
        <button type="button" className="secondary"
          disabled={busy || loading} onClick={refresh}>
          <RefreshCw size={16}/> Atualizar
        </button>

        {canManage && <button type="button"
          disabled={busy} onClick={() => openModal('create')}>
          <Plus size={16}/> Novo professor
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
        <input
          aria-label="Buscar professor"
          placeholder="Nome ou telefone"
          value={draft}
          maxLength={120}
          onChange={e => setDraft(e.target.value)}
        />

        <button type="submit">
          <Search size={16}/> Buscar
        </button>

        <button type="button" className="secondary"
          aria-expanded={filtersOpen}
          aria-controls="lessons-filter-options"
          onClick={() => setFiltersOpen(v => !v)}>
          <SlidersHorizontal size={16}/>
          Filtros{status !== 'ACTIVE' ? ' (1)' : ''}
        </button>
      </form>

      <div id="lessons-filter-options"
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

        <button type="button" className="secondary"
          onClick={clearFilters}>
          Limpar
        </button>
      </div>
    </section>

    {loading ? <p className="lessons-empty">Carregando...</p>
      : !error && !rows.length
        ? <p className="lessons-empty">
            Nenhum professor encontrado.
          </p>
        : <div className="lessons-grid">
            {rows.map(teacher => <TeacherCard
              key={teacher.id}
              teacher={teacher}
              busy={busy}
              canManage={canManage}
              onEdit={t => openModal('edit', t)}
              onStatus={t => openModal('status', t)}
            />)}
          </div>
    }

    {(page > 1 || hasMore) && <PaginacaoLista
      page={page}
      hasMore={hasMore}
      loading={loading || busy}
      onPageChange={setPage}
    />}

    {modal && modal.kind !== 'status' && <TeacherForm
      teacher={modal.teacher}
      busy={busy}
      error={modalError}
      onSave={save}
      onClose={closeModal}
    />}

    {modal?.kind === 'status' && <Modal
      title={modal.teacher.active ? 'Inativar professor' : 'Reativar professor'}
      busy={busy}
      onClose={closeModal}
    >
      <div className="lessons-form">
        <p>Confirma a alteração de situação de <strong>
          {modal.teacher.name}
        </strong>?</p>

        <p className="lessons-note">
          O histórico do professor será preservado.
        </p>

        {modalError && <p className="financial-feedback error">
          {modalError}
        </p>}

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

export default function Aulas({ user, csrf }) {
  const [tab, setTab] = useState('teachers');

  return <div className="lessons-page">
    <nav className="lessons-tabs" aria-label="Módulos de aulas">
      <button type="button"
        className={tab === 'teachers' ? '' : 'secondary'}
        aria-pressed={tab === 'teachers'}
        onClick={() => setTab('teachers')}>
        Professores
      </button>

      <button type="button"
        className={tab === 'plans' ? '' : 'secondary'}
        aria-pressed={tab === 'plans'}
        onClick={() => setTab('plans')}>
        Planos
      </button>
      <button type="button"
        className={tab === 'classes' ? '' : 'secondary'}
        aria-pressed={tab === 'classes'}
        onClick={() => setTab('classes')}>
        Turmas
      </button>
      <button type="button"
        className={tab === 'enrollments' ? '' : 'secondary'}
        aria-pressed={tab === 'enrollments'}
        onClick={() => setTab('enrollments')}>
        Matrículas
      </button>
    </nav>

    {tab === 'teachers'
      ? <Professores user={user} csrf={csrf}/>
      : tab === 'plans'
        ? <AulaPlanos user={user} csrf={csrf}/>
        : tab === 'classes'
          ? <AulaTurmas user={user} csrf={csrf}/>
          : <AulaMatriculas user={user} csrf={csrf}/>}
  </div>;
}
