import React, { useEffect, useRef, useState } from 'react';

import {
  CalendarDays, Plus, RefreshCw, ArrowLeft,
} from 'lucide-react';

import Modal from '../components/Modal.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';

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

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const executing = useRef(false);

  const key = `${status}:${page}:${revision}`;
  const current = result?.key === key ? result : null;
  const rows = current?.data?.schedules ?? [];
  const loading = !current;

  const refresh = () => setRevision(v => v + 1);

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

  return <div className="lessons-page">

    <div className="lessons-toolbar">
      <h2>Horários da turma</h2>

      <div className="lessons-toolbar-actions">
        <button type="button" className="secondary"
          disabled={busy} onClick={onBack}>
          <ArrowLeft size={16}/> Turmas
        </button>

        <button type="button" className="secondary"
          disabled={busy || loading} onClick={refresh}>
          <RefreshCw size={16}/> Atualizar
        </button>

        {canManage && row.active &&
          <button type="button" disabled={busy}
            onClick={() => open('create')}>
            <Plus size={16}/> Novo horário
          </button>}
      </div>
    </div>

    <div className="lessons-card lessons-charge-student">
      <div className="lessons-card-header">
        <div className="lessons-avatar">
          <CalendarDays size={23}/>
        </div>

        <div className="lessons-card-name">
          <h3>{row.name}</h3>
          <p className="lessons-note">{row.modality}</p>
        </div>
      </div>

      <dl className="lessons-class-details">
        <div>
          <dt>Professor</dt>
          <dd>{row.teacher?.name ?? 'Não definido'}</dd>
        </div>

        <div>
          <dt>Situação</dt>
          <dd>{row.active ? 'Ativa' : 'Inativa'}</dd>
        </div>
      </dl>
    </div>

    {feedback && <p className="financial-feedback success"
      role="status">{feedback}</p>}

    <section className="lessons-filter">
      <div className="lessons-filter-options">
        <label>
          Situação
          <select value={status} onChange={event => {
            setStatus(event.target.value);
            setPage(1);
          }}>
            <option value="ACTIVE">Vigentes e agendados</option>
            <option value="ENDED">Encerrados</option>
            <option value="CANCELED">Cancelados</option>
            <option value="ALL">Todos</option>
          </select>
        </label>
      </div>
    </section>

    {loading
      ? <p className="lessons-empty">Carregando...</p>
      : current.error
        ? <p className="financial-feedback error"
            role="alert">{current.error}</p>
        : !rows.length
          ? <p className="lessons-empty">
              Nenhum horário encontrado.
            </p>
          : <div className="lessons-grid">
              {rows.map(schedule =>
                <article className="lessons-card" key={schedule.id}>

                  <div className="lessons-card-header">
                    <div className="lessons-avatar">
                      <CalendarDays size={21}/>
                    </div>

                    <div className="lessons-card-name">
                      <h3>{weekdays[schedule.weekDay]}</h3>

                      <span className={
                        'lessons-status ' +
                        (schedule.status === 'ACTIVE'
                          ? 'active' : 'inactive')
                      }>
                        {scheduleLabel(schedule)}
                      </span>
                    </div>
                  </div>

                  <div className="lessons-plan-value">
                    <strong>
                      {timeLabel(schedule.startMinute)} – {timeLabel(schedule.endMinute)}
                    </strong>
                  </div>

                  <dl className="lessons-class-details">
                    <div>
                      <dt>Quadra</dt>
                      <dd>{schedule.court.name}</dd>
                    </div>
                    <div>
                      <dt>Início</dt>
                      <dd>{formatDateOnly(schedule.startsOn)}</dd>
                    </div>
                    <div>
                      <dt>Término</dt>
                      <dd>{schedule.endsOn
                        ? formatDateOnly(schedule.endsOn)
                        : 'Sem término'}</dd>
                    </div>
                  </dl>

                  {canManage && schedule.status === 'ACTIVE' &&
                    <div className="lessons-card-actions">
                      <button type="button" className="secondary"
                        onClick={() => open('end', schedule)}>
                        {schedule.scheduledEnd
                          ? 'Alterar encerramento'
                          : 'Encerrar horário'}
                      </button>
                    </div>}

                </article>
              )}
            </div>}

    {(page > 1 || current?.data?.hasMore) &&
      <PaginacaoLista
        page={page}
        hasMore={!!current?.data?.hasMore}
        loading={loading || busy}
        onPageChange={setPage}
      />}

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
