import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseLessonPlan,
  parseLessonClass,
  parseLessonQuery,
} from '../src/validators/aulaValidator.js';

const monthly = {
  name: 'Plano mensal',
  billingKind: 'MONTHLY',
  amount: '120.50',
  dueDay: 10,
};

const collective = {
  name: 'Beach Tennis iniciante',
  kind: 'COLLECTIVE',
  modality: 'Beach Tennis',
};

test('plano mensal: valor exato e vencimento', () => {
  const p = parseLessonPlan(monthly);

  assert.equal(p.amount, '120.50');
  assert.equal(p.dueDay, 10);

  assert.throws(() => parseLessonPlan({
    ...monthly, dueDay: 32,
  }));

  assert.throws(() => parseLessonPlan({
    ...monthly, amount: 120.50,
  }));
});

test('plano por aula: não exige vencimento mensal', () => {
  const p = parseLessonPlan({
    name: 'Aula avulsa',
    billingKind: 'PER_CLASS',
    amount: '25.00',
  });

  assert.equal(p.dueDay, null);
  assert.equal(p.amount, '25.00');
});

test('turma coletiva: professor e capacidade opcionais', () => {
  const c = parseLessonClass(collective);

  assert.equal(c.capacity, null);
  assert.equal(c.teacherId, null);

  assert.throws(() => parseLessonClass({
    ...collective, capacity: 1,
  }));
});

test('aula individual possui capacidade de um aluno', () => {
  assert.equal(parseLessonClass({
    ...collective, kind: 'INDIVIDUAL',
  }).capacity, 1);

  assert.throws(() => parseLessonClass({
    ...collective, kind: 'INDIVIDUAL', capacity: 5,
  }));
});

test('planos e turmas rejeitam autoridade externa e edição sem versão', () => {
  assert.throws(() => parseLessonPlan({
    ...monthly, arenaId: 'indevido',
  }));

  assert.throws(() => parseLessonClass({
    ...collective, arenaId: 'indevido',
  }));

  assert.throws(() => parseLessonClass({
    ...collective, active: true,
  }, true));
});

test('filtros de planos e turmas são estritos', () => {
  assert.equal(parseLessonQuery().billingKind, 'ALL');
  assert.equal(parseLessonQuery({}, true).kind, 'ALL');

  assert.throws(() => parseLessonQuery({ status: 'INVALID' }));
});
