import React, { useEffect, useRef, useState } from 'react';

import {
  Plus, Search, RefreshCw, Pencil,
  Power, Users, SlidersHorizontal, CalendarDays,
} from 'lucide-react';

import Modal from '../components/Modal.jsx';
import AulaHorarios from './AulaHorarios.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';
import service from '../services/aulaService.js';

import { hasPermission } from '../utils/permissoes.js';
import { financialError } from '../utils/financeiro.js';

function kindLabel(kind) {
  return kind === 'INDIVIDUAL' ? 'Individual' : 'Coletiva';
}

function classData(row) {
  return {
    name: row.name,
    description: row.description,
    modality: row.modality,
    kind: row.kind,
    teacherId: row.teacherId,
    capacity: row.capacity,
  };
}

function ClassForm({ row, busy, error, onSave, onClose }) {
  const [name, setName] = useState(row?.name ?? '');
  const [description, setDescription] = useState(
    row?.description ?? ''
  );
  const [modality, setModality] = useState(row?.modality ?? '');
  const [kind, setKind] = useState(row?.kind ?? 'COLLECTIVE');
  const [teacherId, setTeacherId] = useState(row?.teacherId ?? '');
  const [capacity, setCapacity] = useState(
    row?.kind === 'COLLECTIVE' && row.capacity != null
      ? String(row.capacity)
      : ''
  );
  const [validation, setValidation] = useState('');

  const [teachers, setTeachers] = useState([]);
  const [teachersLoading, setTeachersLoading] = useState(true);
  const [teachersError, setTeachersError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;

    setTeachersLoading(true);
    setTeachersError('');

    async function load() {
      const items = [];
      let page = 1;
      let more = true;

      while (active && more) {
        const result = await service.teachers({
          status: 'ACTIVE',
          page,
        });

        items.push(...result.teachers);
        more = result.hasMore;
        page += 1;
      }

      if (!active) return;

      if (row?.teacher &&
          !items.some(t => t.id === row.teacher.id)) {
        items.push(row.teacher);
      }

      setTeachers(items);
    }

    load()
      .catch(err => {
        if (active) setTeachersError(financialError(err));
      })
      .finally(() => {
        if (active) setTeachersLoading(false);
      });

    return () => { active = false; };
  }, [row, revision]);

  function submit(event) {
    event.preventDefault();

    if (busy || teachersLoading || teachersError) return;

    if (!name.trim() || !modality.trim()) {
      setValidation('Informe o nome e a modalidade da turma.');
      return;
    }

    let parsedCapacity = null;

    if (kind === 'INDIVIDUAL') {
      parsedCapacity = 1;
    } else if (capacity.trim()) {
      parsedCapacity = Number(capacity);

      if (!Number.isSafeInteger(parsedCapacity) ||
          parsedCapacity < 2 ||
          parsedCapacity > 2147483647) {
        setValidation('Turmas coletivas devem possuir pelo menos dois alunos.');
        return;
      }
    }

    setValidation('');

    onSave({
      name: name.trim(),
      description: description.trim() || null,
      modality: modality.trim(),
      kind,
      teacherId: teacherId || null,
      capacity: parsedCapacity,
    });
  }

  return <Modal
    title={row ? 'Editar turma' : 'Nova turma'}
    busy={busy}
    onClose={onClose}
  >
    <form className="lessons-form" onSubmit={submit}>
      <label>
        Nome da turma
        <input
          value={name}
          maxLength={120}
          required
          disabled={busy}
          placeholder="Ex.: Beach Tennis iniciante"
          onChange={e => setName(e.target.value)}
        />
      </label>

      <label>
        Modalidade
        <input
          value={modality}
          maxLength={80}
          required
          disabled={busy}
          placeholder="Ex.: Beach Tennis"
          onChange={e => setModality(e.target.value)}
        />
      </label>

      <label>
        Tipo de aula
        <select
          value={kind}
          disabled={busy}
          onChange={e => setKind(e.target.value)}
        >
          <option value="COLLECTIVE">Coletiva</option>
          <option value="INDIVIDUAL">Individual</option>
        </select>
      </label>

      <label>
        Professor (opcional)
        <select
          value={teacherId}
          disabled={busy || teachersLoading || !!teachersError}
          onChange={e => setTeacherId(e.target.value)}
        >
          <option value="">
            {teachersLoading ? 'Carregando...' : 'Sem professor'}
          </option>

          {teachers.map(teacher => <option
            key={teacher.id}
            value={teacher.id}
          >
            {teacher.name}{teacher.active ? '' : ' (Inativo)'}
          </option>)}
        </select>
      </label>

      {teachersError && <>
        <p className="financial-feedback error" role="alert">
          {teachersError}
        </p>

        <button
          type="button"
          className="secondary"
          disabled={busy || teachersLoading}
          onClick={() => setRevision(r => r + 1)}
        >
          Tentar carregar professores novamente
        </button>
      </>}

      {kind === 'INDIVIDUAL'
        ? <label>
            Capacidade
            <input value="1 aluno" disabled readOnly/>
          </label>
        : <label>
            Capacidade (opcional)
            <input
              type="number"
              min={2}
              max={2147483647}
              step={1}
              value={capacity}
              disabled={busy}
              placeholder="Não definida"
              onChange={e => setCapacity(e.target.value)}
            />
          </label>}

      <label>
        Descrição (opcional)
        <textarea
          value={description}
          maxLength={500}
          rows={3}
          disabled={busy}
          onChange={e => setDescription(e.target.value)}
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
          disabled={busy || teachersLoading || !!teachersError}>
          {busy ? 'Salvando...' : 'Salvar turma'}
        </button>
      </div>
    </form>
  </Modal>;
}

function ClassCard({
  row, canManage, canReadCourts, busy,
  onEdit, onStatus, onStudents, onSchedules
}) {
  return <article className="lessons-card">
    <div className="lessons-card-header">
      <div className="lessons-avatar">
        <Users size={21}/>
      </div>

      <div className="lessons-card-name">
        <h3>{row.name}</h3>

        <span className={
          'lessons-status ' + (row.active ? 'active' : 'inactive')
        }>
          {row.active ? 'Ativa' : 'Inativa'}
        </span>
      </div>
    </div>

    <dl className="lessons-class-details">
      <div>
        <dt>Modalidade</dt>
        <dd>{row.modality}</dd>
      </div>

      <div>
        <dt>Tipo</dt>
        <dd>{kindLabel(row.kind)}</dd>
      </div>

      <div>
        <dt>Professor</dt>
        <dd>{row.teacher?.name ?? 'Não definido'}</dd>
      </div>

      <div>
        <dt>Capacidade</dt>
        <dd>{row.capacity ?? 'Não definida'}</dd>
      </div>
    </dl>

    {row.description &&
      <p className="lessons-note">{row.description}</p>}

    <div className="lessons-card-actions">
      <button type="button"
        className="secondary lessons-view-students"
        disabled={busy}
        onClick={() => onStudents(row)}>
        <Users size={16}/> Ver alunos
      </button>

      {canReadCourts && <button type="button"
        className="secondary"
        disabled={busy}
        onClick={() => onSchedules(row)}>
        <CalendarDays size={16}/> Horários
      </button>}

      {canManage && <>
        <button type="button" className="secondary"
          disabled={busy} onClick={() => onEdit(row)}>
          <Pencil size={16}/> Editar
        </button>

        <button type="button" className="secondary"
          disabled={busy} onClick={() => onStatus(row)}>
          <Power size={16}/>
          {row.active ? 'Inativar' : 'Reativar'}
        </button>
      </>}
    </div>
  </article>;
}

export default function AulaTurmas({ user, csrf }) {
  const canManage = hasPermission(user, 'lessons.manage');
  const canReadCourts = hasPermission(user, 'courts.read');
  const [scheduleClass, setScheduleClass] = useState(null);

  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [kind, setKind] = useState('ALL');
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

    service.classes({ search, status, kind, page })
      .then(result => {
        if (!active) return;
        setRows(result.classes);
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
  }, [search, status, kind, page, revision]);

  const refresh = () => setRevision(r => r + 1);

  function openModal(kind, row = null) {
    if (busy || !canManage) return;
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
    setKind('ALL');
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
      const row = modal.row;

      if (modal.kind === 'status') {
        await service.updateClass(row.id, {
          ...classData(row),
          active: !row.active,
          expectedVersion: row.version,
        }, csrf);
      } else if (row) {
        await service.updateClass(row.id, {
          ...data,
          active: row.active,
          expectedVersion: row.version,
        }, csrf);
      } else {
        await service.createClass(data, csrf);
        clearFilters();
      }

      setModal(null);
      setPage(1);
      setFeedback('Turma salva com sucesso.');
      refresh();
    } catch (err) {
      setModalError(financialError(err));
    } finally {
      executing.current = false;
      setBusy(false);
    }
  }

  if (scheduleClass && canReadCourts) {
    return <AulaHorarios
      key={scheduleClass.id}
      row={scheduleClass}
      canManage={canManage}
      csrf={csrf}
      onBack={() => setScheduleClass(null)}
    />;
  }

  return <div className="lessons-page">
    {feedback && <p className="financial-feedback success"
      role="status">{feedback}</p>}

    {error && <p className="financial-feedback error"
      role="alert">{error}</p>}

    <div className="lessons-toolbar">
      <h2>Turmas</h2>

      <div className="lessons-toolbar-actions">
        <button type="button" className="secondary"
          disabled={busy || loading} onClick={refresh}>
          <RefreshCw size={16}/> Atualizar
        </button>

        {canManage && <button type="button"
          disabled={busy} onClick={() => openModal('create')}>
          <Plus size={16}/> Nova turma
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
          aria-label="Buscar turma"
          placeholder="Nome ou modalidade"
          value={draft} maxLength={120}
          onChange={e => setDraft(e.target.value)}
        />

        <button type="submit">
          <Search size={16}/> Buscar
        </button>

        <button type="button" className="secondary"
          aria-expanded={filtersOpen}
          aria-controls="lesson-classes-filter-options"
          onClick={() => setFiltersOpen(v => !v)}>
          <SlidersHorizontal size={16}/> Filtros
        </button>
      </form>

      <div id="lesson-classes-filter-options"
        className="lessons-filter-options"
        hidden={!filtersOpen}>

        <label>
          Situação
          <select value={status} onChange={e => {
            setStatus(e.target.value);
            setPage(1);
          }}>
            <option value="ACTIVE">Ativas</option>
            <option value="INACTIVE">Inativas</option>
            <option value="ALL">Todas</option>
          </select>
        </label>

        <label>
          Tipo de aula
          <select value={kind} onChange={e => {
            setKind(e.target.value);
            setPage(1);
          }}>
            <option value="ALL">Todos</option>
            <option value="INDIVIDUAL">Individual</option>
            <option value="COLLECTIVE">Coletiva</option>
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
            Nenhuma turma encontrada.
          </p>
        : <div className="lessons-grid">
            {rows.map(row => <ClassCard
              key={row.id}
              row={row}
              busy={busy}
              canManage={canManage}
              canReadCourts={canReadCourts}
              onSchedules={setScheduleClass}
              onEdit={r => openModal('edit', r)}
              onStatus={r => openModal('status', r)}
              onStudents={r => setModal({ kind: 'students', row: r })}
            />)}
          </div>}

    {(page > 1 || hasMore) && <PaginacaoLista
      page={page}
      hasMore={hasMore}
      loading={loading || busy}
      onPageChange={setPage}
    />}

    {modal && ['create', 'edit'].includes(modal.kind) && <ClassForm
      row={modal.row}
      busy={busy}
      error={modalError}
      onSave={save}
      onClose={closeModal}
    />}

    {modal?.kind === 'students' && <ClassStudentsModal
      row={modal.row}
      onClose={closeModal}
    />}

    {modal?.kind === 'status' && <Modal
      title={modal.row.active ? 'Inativar turma' : 'Reativar turma'}
      busy={busy}
      onClose={closeModal}
    >
      <div className="lessons-form">
        <p>
          Confirma a alteração de situação de
          {' '}<strong>{modal.row.name}</strong>?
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


function ClassStudentsModal({ row, onClose }) {
  const [students, setStudents] = useState([]);
  const [status, setStatus] = useState('ACTIVE');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError('');

    service.enrollments({
      lessonClassId: row.id,
      status,
      page,
    })
      .then(result => {
        if (!active) return;
        setStudents(result.enrollments);
        setHasMore(result.hasMore);
      })
      .catch(err => {
        if (!active) return;
        setStudents([]);
        setHasMore(false);
        setError(financialError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [row.id, status, page]);

  function formatDate(value) {
    if (!value) return '';

    const [year, month, day] = value.split('T')[0].split('-');

    return `${day}/${month}/${year}`;
  }

  function studentStatus(student) {
    if (student.status === 'CANCELED') return 'Cancelada';
    if (student.status === 'ENDED') return 'Encerrada';
    if (student.scheduledStart) return 'Início agendado';
    if (student.scheduledEnd) return 'Encerramento agendado';
    return 'Ativa';
  }

  return <Modal
    title={'Alunos — ' + row.name}
    busy={false}
    onClose={onClose}
  >
    <div className="lessons-form">
      <p className="lessons-note">
        Capacidade da turma: {row.capacity ?? 'Não definida'}
      </p>

      <label>
        Situação das matrículas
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

      {error && <p className="financial-feedback error"
        role="alert">{error}</p>}

      {loading
        ? <p className="lessons-empty">Carregando alunos...</p>
        : !error && students.length === 0
          ? <p className="lessons-empty">
              Nenhum aluno encontrado nesta turma.
            </p>
          : <div className="lessons-student-list">
              {students.map(student =>
                <article className="lessons-student-row"
                  key={student.id}>

                  <div>
                    <strong>{student.client.name}</strong>

                    <p className="lessons-note">
                      {student.lessonPlan.name}
                    </p>

                    <p className="lessons-note">
                      Início: {formatDate(student.startDate)}
                    </p>

                    {student.endDate &&
                      <p className="lessons-note">
                        Encerramento: {formatDate(student.endDate)}
                      </p>}
                  </div>

                  <span className={
                    'lessons-status ' +
                    (student.status === 'ACTIVE'
                      ? 'active' : 'inactive')
                  }>
                    {studentStatus(student)}
                  </span>
                </article>
              )}
            </div>}

      {(page > 1 || hasMore) &&
        <PaginacaoLista
          page={page}
          hasMore={hasMore}
          loading={loading}
          onPageChange={setPage}
        />}

      <div className="lessons-actions">
        <button type="button" className="secondary"
          onClick={onClose}>Fechar</button>
      </div>
    </div>
  </Modal>;
}
