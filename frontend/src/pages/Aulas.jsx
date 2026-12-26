import React, { useEffect, useRef, useState } from 'react';

import { Pencil, Plus } from 'lucide-react';

import AulaPlanos from './AulaPlanos.jsx';
import AulaTurmas from './AulaTurmas.jsx';
import AulaMatriculas from './AulaMatriculas.jsx';
import Modal from '../components/Modal.jsx';
import ListaCadastros, { Abas, DetalhesCadastro } from '../components/cadastros/ListaCadastros.jsx';
import { BuscaContas, FiltroSituacao } from '../components/financeiro/ListaContas.jsx';
import service from '../services/aulaService.js';

import { hasPermission } from '../utils/permissoes.js';
import { formatPhone } from '../utils/clientes.js';
import { financialError } from '../utils/financeiro.js';

import './Aulas.css';

function TeacherForm({ teacher, busy, error, onSave, onClose }) {
  const [name, setName] = useState(teacher?.name ?? '');
  const [phone, setPhone] = useState(formatPhone(teacher?.phone));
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

const statusOptions = [
  { value: 'ACTIVE', label: 'Ativos' },
  { value: 'INACTIVE', label: 'Inativos' },
  { value: 'ALL', label: 'Todos' },
];

function Professores({ user, csrf, abas }) {
  const canManage = hasPermission(user, 'lessons.manage');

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
      setFeedback(teacher ? 'Professor atualizado.' : 'Professor cadastrado.');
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

  return <div className="record-page lessons-page">
    <div className="bill-toolbar">
      {abas}
      {canManage && <div className="bill-toolbar-actions">
        <button type="button" disabled={busy}
          onClick={() => openModal('create')}>
          <Plus size={18} aria-hidden="true"/> Novo professor
        </button>
      </div>}
    </div>

    {feedback && <p className="financial-feedback success"
      role="status">{feedback}</p>}

    <BuscaContas
      placeholder="Buscar por nome ou telefone"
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
      label="Lista de professores"
      items={rows}
      loading={loading}
      error={error}
      onRetry={refresh}
      emptyTitle="Nenhum professor encontrado"
      emptyText="Confira a busca ou troque a situação."
      describe={teacher => ({
        title: teacher.name,
        subtitle: formatPhone(teacher.phone) || 'Sem telefone',
        badge: teacher.active ? null : { label: 'Inativo' },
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
        ['Telefone', formatPhone(details.phone) || 'Não informado'],
        ['Situação', details.active ? 'Ativo' : 'Inativo'],
        ['Observações', details.note],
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
        <p>
          {modal.teacher.active ? 'Inativar' : 'Reativar'}
          {' '}<strong>{modal.teacher.name}</strong>?
        </p>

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

const tabs = [
  { value: 'enrollments', label: 'Matrículas', page: AulaMatriculas },
  { value: 'classes', label: 'Turmas', page: AulaTurmas },
  { value: 'plans', label: 'Planos', page: AulaPlanos },
  { value: 'teachers', label: 'Professores', page: Professores },
];

export default function Aulas({ user, csrf }) {
  const [tab, setTab] = useState('enrollments');
  const Page = tabs.find(item => item.value === tab).page;

  return <Page
    user={user}
    csrf={csrf}
    abas={<Abas label="Aulas" tabs={tabs} value={tab} onChange={setTab}/>}
  />;
}
