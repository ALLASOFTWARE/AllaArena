import React, { useEffect, useRef, useState } from 'react';

import { CalendarDays, Pencil, Plus, Users } from 'lucide-react';

import Modal from '../components/Modal.jsx';
import AulaHorarios from './AulaHorarios.jsx';
import CampoSelect from '../components/CampoSelect.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';
import ListaCadastros, { DetalhesCadastro } from '../components/cadastros/ListaCadastros.jsx';
import { BuscaContas, FiltroSituacao } from '../components/financeiro/ListaContas.jsx';
import { EscolhaOpcoes } from '../components/financeiro/FormasPagamento.jsx';
import service from '../services/aulaService.js';

import { hasPermission } from '../utils/permissoes.js';
import { financialError, formatDateOnly } from '../utils/financeiro.js';

const statusOptions = [
  { value: 'ACTIVE', label: 'Ativas' },
  { value: 'INACTIVE', label: 'Inativas' },
  { value: 'ALL', label: 'Todas' },
];

const kindOptions = [
  { value: 'COLLECTIVE', label: 'Coletiva' },
  { value: 'INDIVIDUAL', label: 'Individual' },
];

const studentOptions = [
  { value: 'ACTIVE', label: 'Ativos' },
  { value: 'ENDED', label: 'Encerrados' },
  { value: 'CANCELED', label: 'Cancelados' },
  { value: 'ALL', label: 'Todos' },
];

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

      <EscolhaOpcoes
        label="Tipo de aula"
        options={kindOptions}
        value={kind}
        disabled={busy}
        onChange={setKind}
      />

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

export default function AulaTurmas({ user, csrf, abas }) {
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
      setFeedback(row ? 'Turma atualizada.' : 'Turma cadastrada.');
      refresh();
    } catch (err) {
      setModalError(financialError(err));
    } finally {
      executing.current = false;
      setBusy(false);
    }
  }

  function showStudents(row) {
    setDetails(null);
    setFeedback('');
    setModal({ kind: 'students', row });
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

  return <div className="record-page lessons-page">
    <div className="bill-toolbar">
      {abas}
      {canManage && <div className="bill-toolbar-actions">
        <button type="button" disabled={busy}
          onClick={() => openModal('create')}>
          <Plus size={18} aria-hidden="true"/> Nova turma
        </button>
      </div>}
    </div>

    {feedback && <p className="financial-feedback success"
      role="status">{feedback}</p>}

    <BuscaContas
      placeholder="Buscar turma ou modalidade"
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
      activeCount={kind === 'ALL' ? 0 : 1}
    >
      <div className="financial-fields-grid">
        <CampoSelect
          label="Tipo de aula"
          placeholder=""
          value={kind}
          onChange={e => { setKind(e.target.value); setPage(1); }}
          options={[{ value: 'ALL', label: 'Todos' }, ...kindOptions]}
        />
      </div>
    </BuscaContas>

    <FiltroSituacao
      options={statusOptions}
      value={status}
      onChange={value => { setStatus(value); setPage(1); }}
    />

    <ListaCadastros
      label="Lista de turmas"
      items={rows}
      loading={loading}
      error={error}
      onRetry={refresh}
      emptyTitle="Nenhuma turma encontrada"
      emptyText="Confira a busca ou troque a situação."
      describe={row => ({
        title: row.name,
        subtitle: `${row.modality} · ${row.teacher?.name ?? 'Sem professor'}`,
        badge: row.active ? null : { label: 'Inativa' },
        value: row.kind === 'INDIVIDUAL' ? 'Individual' : 'Coletiva',
        note: row.kind === 'COLLECTIVE' && row.capacity ? `até ${row.capacity} alunos` : null,
        action: { label: 'Ver alunos', icon: Users, disabled: busy, onClick: () => showStudents(row) },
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
        ['Modalidade', details.modality],
        ['Tipo', kindLabel(details.kind)],
        ['Professor', details.teacher?.name ?? 'Não definido'],
        ['Capacidade', details.capacity ?? 'Não definida'],
        ['Situação', details.active ? 'Ativa' : 'Inativa'],
        ['Descrição', details.description],
      ]}
    >
      {canManage && <>
        <button type="button" className="secondary"
          onClick={() => { setDetails(null); openModal('status', details); }}>
          {details.active ? 'Inativar' : 'Reativar'}
        </button>
        <button type="button" className="secondary"
          onClick={() => { setDetails(null); openModal('edit', details); }}>
          <Pencil size={16} aria-hidden="true"/> Editar
        </button>
      </>}
      <button type="button" className="secondary" onClick={() => showStudents(details)}>
        <Users size={16} aria-hidden="true"/> Alunos
      </button>
      {canReadCourts && <button type="button"
        onClick={() => { setScheduleClass(details); setDetails(null); }}>
        <CalendarDays size={16} aria-hidden="true"/> Horários
      </button>}
    </DetalhesCadastro>}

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
          {modal.row.active ? 'Inativar' : 'Reativar'}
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

  function studentStatus(student) {
    if (student.status === 'CANCELED') return 'Cancelada';
    if (student.status === 'ENDED') return 'Encerrada';
    if (student.scheduledStart) return 'Início agendado';
    if (student.scheduledEnd) return 'Encerramento agendado';
    return 'Ativa';
  }

  return <Modal
    title={`Alunos de ${row.name}`}
    busy={false}
    onClose={onClose}
  >
    <div className="lessons-form">
      {row.capacity && <p className="lessons-note">
        Capacidade da turma: {row.capacity} {row.capacity === 1 ? 'aluno' : 'alunos'}
      </p>}

      <FiltroSituacao
        options={studentOptions}
        value={status}
        onChange={value => { setStatus(value); setPage(1); }}
      />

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
                    <span>
                      {student.lessonPlan.name} · desde {formatDateOnly(student.startDate)}
                      {student.endDate && ` até ${formatDateOnly(student.endDate)}`}
                    </span>
                  </div>

                  {studentStatus(student) !== 'Ativa' &&
                    <span className="status-badge status-badge--neutral">
                      {studentStatus(student)}
                    </span>}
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
