import test from 'node:test';
import assert from 'node:assert/strict';

import {
  monthlyReminderTargets,
  brazilScheduledAt,
  parseMonthlyReminderPolicy,
} from '../src/utils/whatsappMonthly.js';

const date = value => new Date(value + 'T00:00:00Z');

test('WhatsApp: lembretes respeitam a virada do ano', () => {
  const targets = monthlyReminderTargets(
    date('2026-12-31'),
    {
      monthlyBeforeDays: 3,
      monthlyAfterDays: 3,
    }
  );

  assert.deepEqual(
    targets.map(t => [
      t.kind,
      t.dueDate.toISOString().slice(0, 10),
    ]),
    [
      ['MONTHLY_BEFORE_DUE', '2027-01-03'],
      ['MONTHLY_DUE', '2026-12-31'],
      ['MONTHLY_OVERDUE', '2026-12-28'],
    ]
  );
});

test('WhatsApp: intervalos personalizáveis', () => {
  const targets = monthlyReminderTargets(
    date('2027-01-02'),
    {
      monthlyBeforeDays: 5,
      monthlyAfterDays: 2,
    }
  );

  assert.equal(
    targets[0].dueDate.toISOString().slice(0, 10),
    '2027-01-07'
  );

  assert.equal(
    targets[2].dueDate.toISOString().slice(0, 10),
    '2026-12-31'
  );
});

test('WhatsApp: agenda no horário de Brasília', () => {
  assert.equal(
    brazilScheduledAt(date('2026-12-29'), 540).toISOString(),
    '2026-12-29T12:00:00.000Z'
  );
});

test('WhatsApp: valida intervalos e campos de autoridade', () => {
  const input = {
    expectedVersion: 1,
    monthlyBeforeDays: 3,
    monthlyAfterDays: 3,
  };

  assert.deepEqual(parseMonthlyReminderPolicy(input), input);

  for (const change of [
    { monthlyBeforeDays: 0 },
    { monthlyAfterDays: 31 },
    { expectedVersion: 0 },
    { arenaId: 'outra-arena' },
  ]) {
    assert.throws(
      () => parseMonthlyReminderPolicy({
        ...input,
        ...change,
      }),
      /Intervalos de lembrete inválidos/
    );
  }
});
