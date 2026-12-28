import assert from 'node:assert/strict';
import test from 'node:test';

import { buildExcel } from '../frontend/src/utils/arquivoExcel.js';
import { buildPdf } from '../frontend/src/utils/arquivoPdf.js';
import { cellText, reportDocument } from '../frontend/src/utils/relatorioDocumento.js';
import { reportTabs } from '../frontend/src/utils/relatorios.js';

const tabs = Object.fromEntries(reportTabs({
  role: 'OWNER', permissions: ['sales.read', 'clients.read', 'courts.read', 'reservations.read'],
}).map(tab => [tab.kind, tab]));
const options = { arena: 'Arena & Praia', now: new Date('2026-12-28T15:00:00Z') };
const period = { from: '2026-12-01', to: '2026-12-28' };
const latin = bytes => Buffer.from(bytes).toString('latin1');
const hex = text => Buffer.from(text, 'latin1').toString('hex');

const financial = {
  period, asOf: '2026-12-28',
  payables: { outstandingAmount: '10.00', openCount: 1, overdueAmount: '0.00', overdueCount: 0 },
};

function sales(clients) {
  const order = { closedCount: 1, grossAmount: '1234.56', discountAmount: '0.00', netAmount: '1234.56', averageTicket: '1234.56' };
  return {
    period,
    sales: { ...order, byDay: [{ day: '2026-12-02', ...order }], byKind: [{ kind: 'TAB', ...order }] },
    products: { items: [], truncated: false },
    dayUse: { orderCount: 0 },
    consumption: { clients, anonymous: { shareCount: 0 }, truncated: false },
  };
}
const client = (name, netAmount = '12.30') => ({ clientId: name, name, orderCount: 1, netAmount });

test('o documento só traz as seções que a API devolveu', () => {
  assert.deepEqual(reportDocument(tabs.financial, financial, options).sections.map(item => item.title), ['A pagar']);
  assert.deepEqual(reportDocument(tabs.people, { period, asOf: period.to }, options).sections, []);
});

test('associações de dias passados aparecem como não disponíveis, nunca zero', () => {
  const minutes = { scheduledMinutes: 90, reservationMinutes: 90, associationMinutes: 0, lessonMinutes: 0, overlapMinutes: 0 };
  const document = reportDocument(tabs.courts, {
    period,
    coverage: { recurringFrom: null, operatingHoursConfigured: false },
    reservations: { activeCount: 1, canceledCount: 0, scheduledAmount: '90.00' },
    schedule: {
      totals: minutes, byCourt: [], hourly: [], weekdays: [],
      daily: [{ date: period.from, ...minutes, associationMinutes: null, lessonMinutes: null }],
    },
  }, options);
  const shown = document.sections.map(item => item.rows.map(row => row.map(cellText)));
  assert.deepEqual(shown[0][2], ['Horas de associações', 'Não disponível']);
  assert.deepEqual(shown[2][0], ['01/12/2026', '1h30', '1h30', 'Não disponível', 'Não disponível']);
  assert.match(document.notes.join(' '), /já passou.*percentual de ocupação/);
});

test('Excel guarda números e datas de verdade e texto sem virar fórmula', () => {
  const file = Buffer.from(buildExcel(reportDocument(tabs.sales, sales([client('=1+1 <b>'), client('Zé\u0001')]), options))).toString('utf8');
  assert.ok(file.startsWith('PK'));
  assert.match(file, /<v>1234\.56<\/v>/);
  assert.match(file, /<v>46358<\/v>/); // 02/12/2026
  assert.match(file, /t="inlineStr"><is><t xml:space="preserve">=1\+1 &lt;b&gt;<\/t>/);
  assert.match(file, /Arena &amp; Praia/);
  assert.ok(!file.includes('<f>') && !file.includes('Zé\u0001'));
  for (const [, name] of file.matchAll(/<sheet name="([^"]+)"/g)) assert.ok(name.length <= 31);
});

test('PDF pagina listas longas, repete o cabeçalho e aponta os objetos certos', () => {
  const clients = Array.from({ length: 100 }, (_, index) => client(`João ${index} (sócio) 🏐`));
  const file = latin(buildPdf(reportDocument(tabs.sales, sales(clients), options)));
  const pages = Number(file.match(/\/Count (\d+)/)[1]);
  assert.ok(pages >= 3);
  assert.ok(file.includes(hex(`Página ${pages} de ${pages}`)));
  assert.ok(file.includes(hex('João 99 (sócio) ?')));
  assert.ok(file.split(hex('Cliente')).length - 1 >= 3);

  const start = Number(file.match(/startxref\n(\d+)/)[1]);
  const offsets = [...file.slice(start).matchAll(/(\d{10}) 00000 n/g)].map(match => Number(match[1]));
  offsets.forEach((offset, index) => assert.ok(file.startsWith(`${index + 1} 0 obj`, offset)));
});

test('PDF aceita nomes maiores que a coluna e listas vazias', () => {
  const file = latin(buildPdf(reportDocument(tabs.sales, sales([client('X'.repeat(200), '9999999999999999.99')]), options)));
  assert.ok(file.includes(hex('R$ 9.999.999.999.999.999,99')));
  assert.ok(file.includes(hex('Nada neste período.')));
});
