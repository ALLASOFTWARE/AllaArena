import test from 'node:test';
import assert from 'node:assert/strict';

import {
  overlaps,
  weeklyDates,
  reservationAmount,
  validateInterval,
  civilDate,
} from '../src/utils/agenda.js';

test('agenda: horários consecutivos não conflitam', () => {
  const a = { startMinute: 1080, endMinute: 1200 };

  assert.equal(overlaps(a, {
    startMinute: 1200, endMinute: 1260,
  }), false);

  assert.equal(overlaps(a, {
    startMinute: 1140, endMinute: 1260,
  }), true);
});

test('agenda: recorrência semanal atravessa meses e anos', () => {
  assert.deepEqual(
    weeklyDates('2026-12-28', 3).map(civilDate),
    ['2026-12-28', '2027-01-04', '2027-01-11']
  );

  assert.throws(() => weeklyDates('2026-12-28', 53));
});

test('agenda: calcula aluguel por duração em centavos', () => {
  assert.equal(
    reservationAmount('60.00', 1080, 1200),
    '120.00'
  );

  assert.equal(
    reservationAmount('60.50', 1080, 1110),
    '30.25'
  );

  assert.equal(
    reservationAmount('0.00', 1080, 1140),
    '0.00'
  );
});

test('agenda: recusa intervalos inválidos', () => {
  assert.throws(() => validateInterval(1200, 1080));
  assert.throws(() => validateInterval(1380, 1500));
});
