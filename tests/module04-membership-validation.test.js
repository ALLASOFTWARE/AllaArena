import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parsePlan,
  parseGroup,
  parseMember,
  parseAssociationQuery,
} from '../src/validators/associacaoValidator.js';

import {
  membershipInvoiceAt,
  todayBrazil,
} from '../src/utils/mensalidade.js';

const id = '10000000-0000-4000-8000-000000000001';

test('associação: valores exatos, vencimentos e autoridade', () => {
  const p = {
    name: 'Mensal',
    amount: '60.5',
    dueDay: 31,
  };

  assert.equal(parsePlan(p).amount, '60.50');

  assert.throws(() => parsePlan({
    ...p, amount: 60.5,
  }));

  assert.throws(() => parsePlan({
    ...p, dueDay: 32,
  }));

  assert.throws(() => parsePlan({
    ...p, arenaId: id,
  }));

  const m = {
    groupId: id,
    clientId: id,
    startsOn: '2026-12-21',
    firstMonthAmount: '30.00',
  };

  assert.equal(parseMember(m).monthlyAmount, null);
  assert.equal(parseMember(m).firstMonthAmount, '30.00');

  assert.throws(() => parseMember({
    ...m,
    startsOn: '2026-02-30',
  }));

  assert.throws(() => parseAssociationQuery({
    arenaId: id,
  }));
});

test('associação: horários sem sobreposição', () => {
  const p = {
    name: 'Grupo A',
    planId: id,
    schedules: [
      {
        weekDay: 1,
        startMinute: 1080,
        endMinute: 1200,
      },
    ],
  };

  assert.equal(parseGroup(p).schedules.length, 1);

  assert.throws(() => parseGroup({
    ...p,
    schedules: [],
  }));

  assert.throws(() => parseGroup({
    ...p,
    schedules: [
      ...p.schedules,
      {
        weekDay: 1,
        startMinute: 1100,
        endMinute: 1210,
      },
    ],
  }));
});

test('mensalidade: primeiro mês, datas curtas e término', () => {
  const m = {
    startsOn: '2026-01-25',
    dueDay: 10,
    monthlyAmount: '60.00',
    firstMonthAmount: '30.00',
    endsOn: '2026-03-01',
  };

  const first = membershipInvoiceAt(m, '2026-01');

  assert.equal(first.amount, '30.00');

  assert.equal(
    first.dueDate.toISOString().slice(0, 10),
    '2026-01-25'
  );

  assert.equal(
    membershipInvoiceAt(m, '2026-02').amount,
    '60.00'
  );

  assert.equal(
    membershipInvoiceAt(
      { ...m, dueDay: 31 },
      '2026-02'
    ).dueDate.toISOString().slice(0, 10),
    '2026-02-28'
  );

  assert.equal(
    membershipInvoiceAt(m, '2026-04'),
    null
  );

  assert.equal(
    membershipInvoiceAt(m, '2025-12'),
    null
  );

  assert.equal(
    todayBrazil(
      new Date('2027-01-01T01:00:00Z')
    ).toISOString().slice(0, 10),
    '2026-12-31'
  );
});
