import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  axisTicks, busyHours, courtCoverageText, dateSeries, formatMinutes, originLabel, paymentSourceLabel,
  periodDates, periodError, periodFromParams, periodPresets, reportTabs, saleKindLabel,
} from '../frontend/src/utils/relatorios.js';

const today = '2026-12-28';
const names = user => reportTabs(user).map(tab => tab.value);

test('as abas seguem o perfil e as permissões exigidas pela API', () => {
  const all = [
    'sales.read', 'payments.read', 'payables.read', 'charges.read', 'clients.read',
    'associations.read', 'lessons.read', 'reservations.read', 'courts.read',
  ];
  assert.deepEqual(names({ role: 'OWNER', permissions: all }), ['financeiro', 'vendas', 'quadras', 'pessoas']);
  for (const role of ['WAITER', 'ATTENDANT', 'STOCK']) assert.deepEqual(names({ role, permissions: all }), []);
  assert.deepEqual(names({ role: 'FINANCE', permissions: ['payables.read'] }), ['financeiro']);
  assert.deepEqual(names({ role: 'ADMIN', permissions: ['courts.read'] }), []);
  assert.deepEqual(names({ role: 'ADMIN', permissions: ['courts.read', 'reservations.read'] }), ['quadras']);
  assert.deepEqual(names(null), []);
});

test('períodos prontos, inclusive na virada do ano', () => {
  assert.deepEqual(periodDates('hoje', today), { from: today, to: today });
  assert.deepEqual(periodDates('7dias', '2027-01-03'), { from: '2026-12-28', to: '2027-01-03' });
  assert.deepEqual(periodDates('mes', today), { from: '2026-12-01', to: today });
  assert.deepEqual(periodDates('mes-passado', '2027-01-15'), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(periodDates('proximos', today), { from: today, to: '2027-01-03' });
  assert.ok(periodPresets('quadras').some(item => item.value === 'proximos'));
  assert.ok(!periodPresets('vendas').some(item => item.value === 'proximos'));
});

test('período escolhido respeita o limite da API', () => {
  assert.equal(periodError({ from: '2026-01-01', to: '2027-01-01' }), '');
  assert.match(periodError({ from: '2026-01-01', to: '2027-01-02' }), /366/);
  assert.match(periodError({ from: '2026-12-02', to: '2026-12-01' }), /anterior/);
  assert.match(periodError({ from: '2026-02-30', to: '2026-03-01' }), /Informe/);
  assert.match(periodError({ from: '', to: null }), /Informe/);
});

test('endereço inválido volta ao mês atual', () => {
  const read = (query, tab = 'vendas') => periodFromParams(new URLSearchParams(query), tab, today);
  const month = { preset: 'mes', from: '2026-12-01', to: today };
  assert.deepEqual(read(''), month);
  assert.deepEqual(read('periodo=outro&de=2026-13-01&ate=x'), month);
  assert.deepEqual(read('periodo=proximos'), month);
  assert.equal(read('periodo=proximos', 'quadras').preset, 'proximos');
  assert.deepEqual(read('periodo=outro&de=2026-11-01&ate=2026-11-05'), { preset: 'outro', from: '2026-11-01', to: '2026-11-05' });
});

test('dias sem movimento aparecem zerados', () => {
  const { monthly, rows } = dateSeries(
    { from: '2026-12-01', to: '2026-12-03' },
    [{ day: '2026-12-02', netAmount: '-10.50' }], 'day', { netAmount: '0.00' }
  );
  assert.equal(monthly, false);
  assert.deepEqual(rows.map(row => row.netAmount), ['0.00', '-10.50', '0.00']);
  assert.equal(rows[1].tick, '02/12');
});

test('períodos longos somam por mês sem perder centavos', () => {
  const { monthly, rows } = dateSeries(
    { from: '2026-10-15', to: '2026-12-31' },
    [
      { day: '2026-10-20', netAmount: '0.10', closedCount: 1 },
      { day: '2026-10-21', netAmount: '0.20', closedCount: 2 },
      { day: '2026-12-31', netAmount: '-0.05', closedCount: 1 },
    ], 'day', { netAmount: '0.00', closedCount: 0 }
  );
  assert.equal(monthly, true);
  assert.deepEqual(rows.map(row => [row.tick, row.netAmount, row.closedCount]),
    [['10/26', '0.30', 3], ['11/26', '0.00', 0], ['12/26', '-0.05', 1]]);
});

test('a escala inclui o zero e cobre todos os valores', () => {
  for (const values of [[0], [3], [1, 1, 2], [980.5, 12], [-300, 1200], [-5], [123456]]) {
    const ticks = axisTicks(values);
    assert.ok(ticks.includes(0) && ticks[0] <= Math.min(...values) && ticks.at(-1) >= Math.max(...values));
    assert.ok(ticks.length <= 6);
  }
  assert.ok(axisTicks([1, 2], true).every(Number.isInteger));
});

test('horas e cobertura das quadras', () => {
  assert.deepEqual([0, 45, 60, 90, 60 * 1200].map(formatMinutes), ['0h', '45min', '1h', '1h30', '1.200h']);
  const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, scheduledMinutes: [8, 10].includes(hour) ? 60 : 0 }));
  assert.deepEqual(busyHours(hourly).map(row => row.hour), [8, 9, 10]);
  assert.deepEqual(busyHours([]), []);

  const period = { from: '2026-12-01', to: '2026-12-31' };
  assert.match(courtCoverageText(period, { recurringFrom: null }), /já passou/);
  assert.match(courtCoverageText(period, { recurringFrom: today }), /Até 27\/12\/2026.*a partir de 28\/12\/2026/);
  assert.equal(courtCoverageText({ ...period, from: today }, { recurringFrom: today }), '');
});

test('todo valor de enum dos relatórios tem nome em português', () => {
  const schema = readFileSync('prisma/schema.prisma', 'utf8');
  const values = name => schema.match(new RegExp(`enum ${name} \\{([^}]*)\\}`))[1].trim().split(/\s+/);
  assert.deepEqual(values('ChargeOriginKind').filter(value => !originLabel[value]), []);
  assert.deepEqual(values('PayablePaymentSource').filter(value => !paymentSourceLabel[value]), []);
  assert.deepEqual(values('SalesOrderKind').filter(value => !saleKindLabel[value]), []);
});
