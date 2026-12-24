import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gridRange, freeSlots, placeEvents, nowMinute,
} from '../frontend/src/utils/agenda.js';

const event = (startMinute, endMinute, extra = {}) => ({
  startMinute, endMinute, status: 'ACTIVE', ...extra,
});

test('grade começa às 6h e recua quando há evento de madrugada', () => {
  assert.deepEqual(gridRange([]), { start: 360, end: 1440 });
  assert.deepEqual(gridRange([event(315, 375)]), { start: 300, end: 1440 });
});

test('horário ocupado, mesmo parcialmente, não é oferecido', () => {
  const starts = freeSlots(
    [event(1095, 1155)], { start: 1020, end: 1200 }
  ).map(s => s.start);

  assert.deepEqual(starts, [1020, 1050, 1170]);
});

test('sugestão de uma hora respeita o próximo evento e a meia-noite', () => {
  const slots = freeSlots([event(1110, 1170)], { start: 1080, end: 1440 });

  assert.deepEqual(slots[0], { start: 1080, end: 1110 });
  assert.deepEqual(slots.at(-1), { start: 1410, end: 1440 });
  assert.deepEqual(slots[1], { start: 1170, end: 1230 });
});

test('reserva cancelada e horário liberado mantêm a quadra livre', () => {
  const events = [
    event(1080, 1140, { status: 'CANCELED' }),
    event(1140, 1200, { released: true }),
  ];

  assert.equal(freeSlots(events, { start: 1080, end: 1200 }).length, 4);
});

test('eventos sem ocupação não cobrem a reserva ativa', () => {
  const active = event(1080, 1140);
  const canceled = event(1080, 1140, { status: 'CANCELED' });
  const released = event(1110, 1170, { released: true });

  assert.deepEqual(
    placeEvents([active, canceled, released])
      .map(({ left, width }) => [left, width]),
    [[0, 50], [50, 25], [75, 25]]
  );
  assert.equal(placeEvents([active])[0].width, 100);
});

test('hora atual usa o fuso de São Paulo', () => {
  assert.equal(nowMinute(new Date('2026-12-24T03:05:00Z')), 5);
});
