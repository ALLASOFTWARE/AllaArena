import test from 'node:test';
import assert from 'node:assert/strict';
import {
  expenseOccurrenceAt,
  expenseGenerationHorizon,
  pendingExpenseOccurrences,
} from '../src/utils/recorrenciaDespesa.js';

function date(value) {
  return value.toISOString().slice(0, 10);
}

test('recorrência mensal preserva o dia original', () => {
  const rule = {
    frequency: 'MONTHLY',
    firstDueDate: '2027-01-31',
    anchorDay: 31,
  };

  assert.equal(
    date(expenseOccurrenceAt(rule, 0).scheduledDue),
    '2027-01-31'
  );

  assert.equal(
    date(expenseOccurrenceAt(rule, 1).scheduledDue),
    '2027-02-28'
  );

  assert.equal(
    date(expenseOccurrenceAt(rule, 2).scheduledDue),
    '2027-03-31'
  );

  assert.equal(
    date(expenseOccurrenceAt(rule, 2).competenceDate),
    '2027-03-01'
  );
});

test('recorrência iniciada em mês curto preserva âncora', () => {
  const rule = {
    frequency: 'MONTHLY',
    firstDueDate: '2027-02-28',
    anchorDay: 31,
  };

  assert.equal(
    date(expenseOccurrenceAt(rule, 1).scheduledDue),
    '2027-03-31'
  );
});

test('recorrência anual respeita anos bissextos', () => {
  const rule = {
    frequency: 'YEARLY',
    firstDueDate: '2028-02-29',
    anchorDay: 29,
  };

  assert.equal(
    date(expenseOccurrenceAt(rule, 1).scheduledDue),
    '2029-02-28'
  );

  assert.equal(
    date(expenseOccurrenceAt(rule, 4).scheduledDue),
    '2032-02-29'
  );

  assert.equal(
    date(expenseOccurrenceAt(rule, 4).competenceDate),
    '2032-01-01'
  );
});

test('recorrência semanal preserva o dia da semana', () => {
  const rule = {
    frequency: 'WEEKLY',
    firstDueDate: '2027-01-03',
    anchorDay: null,
  };

  const result = expenseOccurrenceAt(rule, 1);

  assert.equal(
    date(result.scheduledDue),
    '2027-01-10'
  );

  assert.equal(
    date(result.competenceDate),
    '2027-01-04'
  );
});

test('recorrência respeita data final inclusiva', () => {
  const rule = {
    frequency: 'MONTHLY',
    firstDueDate: '2027-01-10',
    anchorDay: 10,
    endDate: '2027-03-10',
  };

  assert.equal(
    date(expenseOccurrenceAt(rule, 2).scheduledDue),
    '2027-03-10'
  );

  assert.equal(expenseOccurrenceAt(rule, 3), null);
});

test('recorrência rejeita datas e âncoras inválidas', () => {
  assert.throws(() => expenseOccurrenceAt({
    frequency: 'MONTHLY',
    firstDueDate: '2027-02-30',
    anchorDay: 30,
  }));

  assert.throws(() => expenseOccurrenceAt({
    frequency: 'MONTHLY',
    firstDueDate: '2027-01-15',
    anchorDay: 20,
  }));

  assert.throws(() => expenseOccurrenceAt({
    frequency: 'WEEKLY',
    firstDueDate: '2027-01-10',
    anchorDay: 10,
  }));
});

test('geração considera sete dias de antecedência', () => {
  assert.equal(
    date(expenseGenerationHorizon('2027-01-25')),
    '2027-02-01'
  );

  assert.equal(
    date(expenseGenerationHorizon('2026-12-28')),
    '2027-01-04'
  );
});

test('geração recupera atrasos sem duplicar ou incluir pausas', () => {
  const rule = {
    active: true,
    frequency: 'MONTHLY',
    firstDueDate: '2027-01-31',
    anchorDay: 31,
  };

  const results = pendingExpenseOccurrences(
    rule,
    '2027-05-31',
    {
      occupied: ['2027-01-01'],

      pauses: [{
        pausedOn: '2027-02-01',
        resumedOn: '2027-04-01',
      }],
    }
  );

  assert.deepEqual(
    results.map(item => date(item.scheduledDue)),
    ['2027-04-30', '2027-05-31']
  );
});

test('geração respeita situação e limite do lote', () => {
  const rule = {
    active: true,
    frequency: 'MONTHLY',
    firstDueDate: '2027-01-10',
    anchorDay: 10,
  };

  assert.equal(
    pendingExpenseOccurrences(
      rule,
      '2027-12-31',
      { limit: 2 }
    ).length,
    2
  );

  assert.deepEqual(
    pendingExpenseOccurrences(
      { ...rule, active: false },
      '2027-12-31'
    ),
    []
  );
});