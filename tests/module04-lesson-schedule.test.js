import test from 'node:test';
import assert from 'node:assert/strict';

import {
  lessonOccursOn,
  weeklySlotsOverlap,
  lessonEvents,
} from '../src/services/agendaAvailability.js';

const date = value =>
  new Date(value + 'T00:00:00.000Z');

const slot = {
  id: 'schedule',
  lessonClassId: 'class',
  courtId: 'court',
  weekDay: 1,
  startMinute: 1020,
  endMinute: 1080,
  startsOn: date('2026-12-28'),
  endsOn: null,
  canceledBeforeStart: false,
  lessonClass: { name: 'Iniciante' },
};

test('horário de aula respeita início e dia da semana', () => {
  assert.equal(
    lessonOccursOn(slot, date('2026-12-21')), false
  );

  assert.equal(
    lessonOccursOn(slot, date('2026-12-28')), true
  );

  assert.equal(
    lessonOccursOn(slot, date('2026-12-29')), false
  );
});

test('horário respeita encerramento inclusivo', () => {
  const ended = {
    ...slot,
    endsOn: date('2027-01-04'),
  };

  assert.equal(
    lessonOccursOn(ended, date('2027-01-04')), true
  );

  assert.equal(
    lessonOccursOn(ended, date('2027-01-11')), false
  );
});

test('horário cancelado antes do início não gera aulas', () => {
  assert.equal(
    lessonOccursOn({
      ...slot,
      canceledBeforeStart: true,
    }, date('2026-12-28')),
    false
  );
});

test('horários consecutivos não entram em conflito', () => {
  assert.equal(
    weeklySlotsOverlap(
      slot,
      {
        ...slot,
        startMinute: 1080,
        endMinute: 1140,
      },
      date('2026-12-24')
    ),
    false
  );
});

test('horários sobrepostos entram em conflito', () => {
  assert.equal(
    weeklySlotsOverlap(
      slot,
      {
        ...slot,
        startMinute: 1050,
        endMinute: 1110,
      },
      date('2026-12-24')
    ),
    true
  );
});

test('vigências sem ocorrência comum não conflitam', () => {
  assert.equal(
    weeklySlotsOverlap(
      { ...slot, endsOn: date('2026-12-30') },
      { ...slot, startsOn: date('2026-12-29') },
      date('2026-12-24')
    ),
    false
  );
});

test('cancelamento de uma ocorrência preserva as demais', () => {
  const events = lessonEvents([{
    ...slot,
    releases: [{
      date: date('2026-12-28'),
      released: true,
    }],
  }], [
    date('2026-12-28'),
    date('2027-01-04'),
  ]);

  assert.equal(events.length, 2);
  assert.equal(events[0].kind, 'LESSON');
  assert.equal(events[0].released, true);
  assert.equal(events[1].released, false);
});
