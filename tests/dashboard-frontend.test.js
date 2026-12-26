import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attentionItems, tableOccupancy, upcomingEvents,
} from '../frontend/src/utils/painel.js';

const summary = {
  cash: { scope: 'ALL', openCount: 0 },
  receivables: { overdueCount: 7, overdueAmount: '890.00' },
  membershipCharges: { overdueAmount: '240.00' },
  tuitionCharges: { overdueAmount: '0.00' },
  payables: { overdueCount: 1, overdueAmount: '320.00' },
  stock: {
    lowCount: 5,
    alerts: ['A', 'B', 'C', 'D'].map(name => (
      { name, quantity: '1.500', unit: 'KG' }
    )),
  },
};

test('pendências seguem a ordem de urgência e detalham os valores', () => {
  const items = attentionItems(summary, { canReceive: true });

  assert.deepEqual(items.map(item => item.id),
    ['cash', 'receivables', 'payables', 'stock']);
  assert.match(items[1].detail, /^7 cobranças, com R\$\s240,00 de associações$/);
  assert.equal(items[1].amount, '890.00');
  assert.equal(items[2].detail, '1 despesa');
  assert.equal(items[3].detail, 'A (1,5 KG), B (1,5 KG), C (1,5 KG) e mais 2');
});

test('sem permissão ou sem pendência nada é listado', () => {
  assert.deepEqual(attentionItems({}, { canReceive: true }), []);
  assert.deepEqual(attentionItems({
    cash: { scope: 'OWN', openCount: 1 },
    receivables: { overdueCount: 0, overdueAmount: '0.00' },
    stock: { lowCount: 0, alerts: [] },
  }, { canReceive: true }), []);
});

test('caixa fechado só é pendência para quem recebe', () => {
  const data = { cash: { scope: 'OWN', openCount: 0 } };

  assert.deepEqual(attentionItems(data), []);
  assert.equal(attentionItems(data, { canReceive: true })[0].title,
    'Você não tem caixa aberto');
});

test('próximos horários ignoram encerrados, cancelados e liberados', () => {
  const event = (id, startMinute, endMinute, extra = {}) => ({
    id, kind: 'RESERVATION', name: id, courtId: 'q', status: 'ACTIVE',
    startMinute, endMinute, ...extra,
  });
  const result = upcomingEvents([
    event('depois', 1140, 1200),
    event('encerrado', 960, 1020),
    event('agora', 1020, 1080),
    event('cancelado', 1080, 1140, { status: 'CANCELED' }),
    event('liberado', 1080, 1140, { released: true }),
  ], [{ id: 'q', name: 'Quadra 1' }], 1020);

  assert.deepEqual(result.map(item => [item.name, item.now]),
    [['agora', true], ['depois', false]]);
  assert.equal(result[0].time, '17:00 – 18:00');
  assert.equal(result[0].court, 'Quadra 1');
});

test('mesa inativa não conta como livre', () => {
  assert.deepEqual(tableOccupancy([
    { active: true, order: { id: '1' } },
    { active: true, order: null },
    { active: false, order: null },
  ]), { occupied: 1, free: 1 });
});
