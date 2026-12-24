import test from 'node:test';
import assert from 'node:assert/strict';

import {
  pendingLessonInvoices,
} from '../src/services/geracaoMensalidadeAulaService.js';

const enrollment = {
  billingKind: 'MONTHLY',
  status: 'ACTIVE',
  startDate: '2026-01-20',
  endDate: null,
  amount: '120.50',
  firstMonthAmount: '70.25',
  dueDay: 10,
};

const iso = date => date.toISOString().slice(0, 10);

test('aulas: primeira mensalidade personalizada e vencimento no início', () => {
  const invoices = pendingLessonInvoices(
    enrollment, '2026-02-15'
  );

  assert.equal(invoices.length, 2);

  assert.equal(invoices[0].amount, '70.25');
  assert.equal(iso(invoices[0].competenceDate), '2026-01-01');
  assert.equal(iso(invoices[0].dueDate), '2026-01-20');

  assert.equal(invoices[1].amount, '120.50');
  assert.equal(iso(invoices[1].dueDate), '2026-02-10');
});

test('aulas: primeira mensalidade integral quando não personalizada', () => {
  const invoices = pendingLessonInvoices({
    ...enrollment,
    firstMonthAmount: null,
  }, '2026-01-25');

  assert.equal(invoices[0].amount, '120.50');
});

test('aulas: respeita meses curtos e a âncora do vencimento', () => {
  const invoices = pendingLessonInvoices({
    ...enrollment,
    dueDay: 31,
  }, '2026-03-10');

  assert.equal(iso(invoices[1].dueDate), '2026-02-28');
  assert.equal(iso(invoices[2].dueDate), '2026-03-31');
});

test('aulas: não gera cobranças antes do início nem competências futuras', () => {
  assert.deepEqual(
    pendingLessonInvoices(enrollment, '2026-01-19'),
    []
  );

  const invoices = pendingLessonInvoices(
    enrollment, '2026-02-01'
  );

  assert.equal(invoices.length, 2);
  assert.equal(iso(invoices[1].competenceDate), '2026-02-01');
});

test('aulas: respeita o mês do encerramento e ignora canceladas', () => {
  const invoices = pendingLessonInvoices({
    ...enrollment,
    endDate: '2026-02-03',
  }, '2026-04-20');

  assert.equal(invoices.length, 2);
  assert.equal(iso(invoices[1].competenceDate), '2026-02-01');

  assert.deepEqual(
    pendingLessonInvoices({
      ...enrollment,
      status: 'CANCELED',
    }, '2026-04-20'),
    []
  );
});

test('aulas: plano por aula não gera mensalidades', () => {
  assert.deepEqual(
    pendingLessonInvoices({
      ...enrollment,
      billingKind: 'PER_CLASS',
    }, '2026-03-20'),
    []
  );
});

test('aulas: competências existentes continuam ocupadas e lotes são limitados', () => {
  const invoices = pendingLessonInvoices(
    enrollment,
    '2026-05-20',
    ['2026-01-01', '2026-02-01'],
    2
  );

  assert.equal(invoices.length, 2);

  assert.deepEqual(
    invoices.map(i => iso(i.competenceDate)),
    ['2026-03-01', '2026-04-01']
  );
});
