import test from 'node:test';
import assert from 'node:assert/strict';

import {
  pendingMembershipInvoices,
} from '../src/services/geracaoMensalidadeService.js';

const member = {
  startsOn: '2026-01-25',
  monthlyAmount: '60.00',
  firstMonthAmount: '30.00',
  dueDay: 10,
};

const period = row =>
  row.competenceDate.toISOString().slice(0, 7);

test('mensalidades: não antecipa adesão nem competências futuras', () => {
  assert.deepEqual(
    pendingMembershipInvoices(member, '2026-01-24'),
    []
  );

  const list = pendingMembershipInvoices(
    member,
    '2026-01-25'
  );

  assert.deepEqual(
    list.map(period),
    ['2026-01']
  );

  assert.equal(list[0].amount, '30.00');

  assert.equal(
    list[0].dueDate.toISOString().slice(0, 10),
    '2026-01-25'
  );
});

test('mensalidades: recupera atrasos, respeita término e ignora competências existentes', () => {
  const list = pendingMembershipInvoices(
    { ...member, endsOn: '2026-04-01' },
    '2026-06-01',
    ['2026-02-01']
  );

  assert.deepEqual(
    list.map(period),
    ['2026-01', '2026-03', '2026-04']
  );

  assert.deepEqual(
    list.map(x => x.amount),
    ['30.00', '60.00', '60.00']
  );
});

test('mensalidades: lotes limitados e continuação sem duplicidade', () => {
  const first = pendingMembershipInvoices(
    member,
    '2026-05-01',
    [],
    2
  );

  const second = pendingMembershipInvoices(
    member,
    '2026-05-01',
    first.map(x => x.competenceDate),
    2
  );

  assert.deepEqual(
    first.map(period),
    ['2026-01', '2026-02']
  );

  assert.deepEqual(
    second.map(period),
    ['2026-03', '2026-04']
  );
});
