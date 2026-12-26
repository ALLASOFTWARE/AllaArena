import React, { useEffect, useRef, useState } from 'react';

import { ArrowLeft, CalendarOff, Plus, RefreshCw } from 'lucide-react';

import Modal from '../components/Modal.jsx';
import ListaCadastros, { DetalhesCadastro } from '../components/cadastros/ListaCadastros.jsx';
import { FiltroSituacao } from '../components/financeiro/ListaContas.jsx';

import service from '../services/aulaService.js';
import agenda from '../services/agendaService.js';

import {
  today, timeLabel, allActiveCourts,
} from '../utils/agenda.js';

import {
  financialError, formatDateOnly,
} from '../utils/financeiro.js';

const weekdays = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

const statusOptions = [
  { value: 'ACTIVE', label: 'Vigentes' },
  { value: 'ENDED', label: 'Encerrados' },
  { value: 'CANCELED', label: 'Cancelados' },
  { value: 'ALL', label: 'Todos' },
];

function minutes(value, end = false) {
  const [h, m] = value.split(':').map(Number);
  const result = h * 60 + m;

  return end && result === 0 ? 1440 : result;
}

function ScheduleForm({
  busy, error, onSave, onClose
}) {
  const [courts, setCourts] = useState([]);
  const [courtId, setCourtId] = useState('');
  const [weekDay, setWeekDay] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [startsOn, setStartsOn] = useState(today);
  const [endsOn, setEndsOn] = useState('');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [validation, setValidation] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setLoadError('');

    allActiveCourts(agenda)
      .then(rows => {
        if (active) setCourts(rows);
      })
      .catch(err => {
        if (active) setLoadError(financialError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [revision]);

  function submit(event) {
    event.preventDefault();
    setValidation('');

    if (!courtId || weekDay === '' || !start || !end) {
      setValidation('Informe a quadra, o dia e os horários.');
      return;
    }

    const startMinute = minutes(start);
    const endMinute = minutes(end, true);

    if (startMinute >= endMinute) {
      setValidation('O horário final deve ser posterior ao inicial.');
      return;
    }

    onSave({
      courtId,
      weekDay: Number(weekDay),
      startMinute,
      endMinute,
      startsOn,
      endsOn: endsOn || null,
    });
  }

  return <Modal title="Novo horário"
    busy={busy} onClose={onClose}>

    <form className="lessons-form" onSubmit={submit}>

      <label>
        Dia da semana
        <select value={weekDay}
          disabled={busy}
          required
          onChange={e => setWeekDay(e.target.value)}>
          <option value="">Selecione o dia</option>
          {weekdays.map((day, index) =>
            <option key={day} value={index}>{day}</option>
          )}
        </select>
      </label>

      <label>
        Quadra
        <select value={courtId}
          disabled={busy || loading || !!loadError}
          required
          onChange={e => setCourtId(e.target.value)}>
          <option value="">
            {loading ? 'Carregando quadras...' : 'Selecione a quadra'}
          </option>

          {courts.map(court =>
            <option value={court.id} key={court.id}>
              {court.name}
            </option>
          )}
        </select>
      </label>

      {loadError && <>
        <p className="financial-feedback error" role="alert">
          {loadError}
        </p>

        <button type="button" className="secondary"
          onClick={() => setRevision(v => v + 1)}>
          Tentar novamente
        </button>
      </>}

      {!loading && !loadError && !courts.length &&
        <p className="lessons-note">
          É necessário cadastrar uma quadra ativa.
        </p>}

      <div className="lessons-schedule-fields">
        <label>
          Horário inicial
          <input type="time" required value={start}
            disabled={busy}
            onChange={e => setStart(e.target.value)}/>
        </label>

        <label>
          Horário final
          <input type="time" required value={end}
            disabled={busy}
            onChange={e => setEnd(e.target.value)}/>
        </label>
      </div>

      <div className="lessons-schedule-fields">
        <label>
          Início da vigência
          <input type="date" required value={startsOn}
            min={today()}
            disabled={busy}
            onChange={e => setStartsOn(e.target.value)}/>
        </label>

        <label>
          Término (opcional)
          <input type="date" value={endsOn}
            min={startsOn}
            disabled={busy}
            onChange={e => setEndsOn(e.target.value)}/>
        </label>
      </div>

      <p className="lessons-note">
        A quadra será reservada automaticamente toda semana
        durante a vigência deste horário.
      </p>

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
          disabled={busy || loading || !!loadError || !courts.length}>
          {busy ? 'Salvando...' : 'Salvar horário'}
        </button>
      </div>

    </form>
  </Modal>;
}

function EndScheduleForm({
  row, busy, error, onSave, onClose
}) {
  const [endsOn, setEndsOn] = useState(
    row.endsOn?.slice(0, 10) ?? today()
  );

  const [reason, setReason] = useState('');

  return <Modal
    title={row.scheduledEnd ? 'Alterar encerramento' : 'Encerrar horário'}
    busy={busy} onClose={onClose}>

    <form className="lessons-form" onSubmit={event => {
      event.preventDefault();

      onSave({
        endsOn,
        expectedVersion: row.version,
        reason: reason.trim(),
      });
    }}>

      <strong>
        {weekdays[row.weekDay]} ·
        {' '}{timeLabel(row.startMinute)} – {timeLabel(row.endMinute)}
      </strong>

      <label>
        Último dia de vigência
        <input type="date" required value={endsOn}
          min={today()}
          disabled={busy}
          onChange={e => setEndsOn(e.target.value)}/>
      </label>

      <p className="lessons-note">
        Os horários após essa data serão liberados.
        Se o término for anterior ao início, o horário será
        cancelado antes da primeira aula.
      </p>

      <label>
        Motivo (opcional)
        <textarea value={reason}
          maxLength={500}
          rows={3}
          disabled={busy}
          onChange={e => setReason(e.target.value)}/>
      </label>

      {error && <p className="financial-feedback error" role="alert">
        {error}
      </p>}

      <div className="lessons-actions">
        <button type="button" className="secondary"
          disabled={busy} onClick={onClose}>
          Voltar
        </button>

        <button type="submit" disabled={busy}>
          {busy ? 'Salvando...' : 'Confirmar'}
        </button>
      </div>

    </form>
  </Modal>;
}

function scheduleLabel(row) {
  if (row.status === 'CANCELED') return 'Cancelado';
  if (row.status === 'ENDED') return 'Encerrado';
  if (row.scheduledStart) return 'Início agendado';
  if (row.scheduledEnd) return 'Encerramento agendado';
  return 'Vigente';
}

export default function AulaHorarios({
  row, canManage, csrf, onBack
}) {
  const [status, setStatus] = useState('ACTIVE');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [editor, setEditor] = useState(null);
  const [details, setDetails] = useState(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const executing = useRef(false);

  const key = `${status}:${page}:${revision}`;
  const current = result?.key === key ? result : null;
  const rows = current?.data?.schedules ?? [];
  const loading = !current;

  const refresh = () => setRevision(v => v + 1);
  const hours = schedule =>
    `${timeLabel(schedule.startMinute)} às ${timeLabel(schedule.endMinute)}`;
  const canEnd = schedule => canManage && schedule.status === 'ACTIVE';

  useEffect(() => {
    let active = true;

    service.schedules(row.id, { status, page })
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

  function open(kind, schedule = null) {
    if (!canManage || busy) return;

    setError('');
    setFeedback('');
    setEditor({ kind, schedule });
  }

  function close() {
    if (!busy) setEditor(null);
  }

  async function save(data) {
    if (!editor || !canManage || executing.current) return;

    executing.current = true;
    setBusy(true);
    setError('');

    try {
      if (editor.kind === 'create') {
        await service.createSchedule(row.id, data, csrf);
        setStatus('ACTIVE');
        setPage(1);
        setFeedback('Horário cadastrado com sucesso.');
      } else {
        await service.endSchedule(
          row.id, editor.schedule.id, data, csrf
        );
        setFeedback('Vigência do horário atualizada.');
      }

      setEditor(null);
      refresh();

    } catch (err) {
      setError(financialError(err));
    } finally {
      executing.current = false;
      setBusy(false);
    }
  }

  return <div className="record-page lessons-page">
    <div className="record-back">
      <button type="button" disabled={busy} onClick={onBack}>
        <ArrowLeft size={18} aria-hidden="true"/> Todas as turmas
      </button>

      <div>
        <button type="button" className="secondary bill-icon-button"
          aria-label="Atualizar" disabled={busy || loading} onClick={refresh}>
          <RefreshCw size={17}/>
        </button>

        {canManage && row.active && <button type="button"
          disabled={busy} onClick={() => open('create')}>
          <Plus size={18} aria-hidden="true"/> Novo horário
        </button>}
      </div>
    </div>

    <div className="record-heading">
      <h2>Horários de {row.name}</h2>
      <p>
        {row.modality} · {row.teacher?.name ?? 'Sem professor'}
        {!row.active && ' · Turma inativa'}
      </p>
    </div>

    {feedback && <p className="financial-feedback success"
      role="status">{feedback}</p>}

    <FiltroSituacao
      options={statusOptions}
      value={status}
      onChange={value => { setStatus(value); setPage(1); }}
    />

    <ListaCadastros
      label="Lista de horários"
      items={rows}
      loading={loading}
      error={current?.error}
      onRetry={refresh}
      emptyTitle="Nenhum horário encontrado"
      emptyText="Os horários da turma reservam a quadra toda semana."
      describe={schedule => ({
        title: `${weekdays[schedule.weekDay]}, ${hours(schedule)}`,
        subtitle: schedule.court.name,
        badge: scheduleLabel(schedule) === 'Vigente'
          ? null
          : { label: scheduleLabel(schedule), tone: schedule.scheduledEnd ? 'warning' : schedule.scheduledStart ? 'info' : 'neutral' },
        note: schedule.endsOn
          ? `até ${formatDateOnly(schedule.endsOn)}`
          : `desde ${formatDateOnly(schedule.startsOn)}`,
        action: canEnd(schedule) ? {
          label: 'Encerrar', icon: CalendarOff, disabled: busy, onClick: () => open('end', schedule),
        } : null,
      })}
      onOpen={setDetails}
      page={page}
      hasMore={Boolean(current?.data?.hasMore)}
      onPage={setPage}
    />

    {details && <DetalhesCadastro
      title={`${weekdays[details.weekDay]}, ${hours(details)}`}
      onClose={() => setDetails(null)}
      fields={[
        ['Quadra', details.court.name],
        ['Situação', scheduleLabel(details)],
        ['Início', formatDateOnly(details.startsOn)],
        ['Término', details.endsOn ? formatDateOnly(details.endsOn) : 'Sem término'],
      ]}
    >
      {canEnd(details) && <button type="button" className="record-danger"
        onClick={() => { setDetails(null); open('end', details); }}>
        {details.scheduledEnd ? 'Alterar encerramento' : 'Encerrar horário'}
      </button>}
    </DetalhesCadastro>}

    {editor?.kind === 'create' &&
      <ScheduleForm
        busy={busy}
        error={error}
        onSave={save}
        onClose={close}
      />}

    {editor?.kind === 'end' &&
      <EndScheduleForm
        row={editor.schedule}
        busy={busy}
        error={error}
        onSave={save}
        onClose={close}
      />}

  </div>;
}
