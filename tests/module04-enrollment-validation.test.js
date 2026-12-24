import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import {
  parseEnrollmentCreate,
  parseEnrollmentEnd,
  parseEnrollmentQuery,
} from '../src/validators/aulaValidator.js';

const input = {
  clientId: randomUUID(),
  lessonClassId: randomUUID(),
  lessonPlanId: randomUUID(),
  startDate: '2026-12-24',
};

test('matrícula: identifica cliente, turma, plano e início', () => {
  const result = parseEnrollmentCreate(input);

  assert.equal(result.clientId, input.clientId);
  assert.equal(result.lessonClassId, input.lessonClassId);
  assert.equal(result.lessonPlanId, input.lessonPlanId);
  assert.equal(result.amount, undefined);
  assert.equal(result.dueDay, undefined);

  assert.equal(
    result.startDate.toISOString(),
    '2026-12-24T00:00:00.000Z'
  );
});

test('matrícula: aceita valor contratado e vencimento personalizados', () => {
  const result = parseEnrollmentCreate({
    ...input,
    amount: '135.25',
    dueDay: 31,
  });

  assert.equal(result.amount, '135.25');
  assert.equal(result.dueDay, 31);
});

test('matrícula: rejeita valores e vencimentos inválidos', () => {
  for (const amount of ['0.00', '-10.00', 'abc']) {
    assert.throws(() => parseEnrollmentCreate({
      ...input,
      amount,
    }));
  }

  for (const dueDay of [0, 32, 1.5, '10']) {
    assert.throws(() => parseEnrollmentCreate({
      ...input,
      dueDay,
    }));
  }
});

test('matrícula: rejeita datas inexistentes e identificações inválidas', () => {
  for (const startDate of [
    '2026-02-30',
    '24/12/2026',
    '2026-13-01',
  ]) {
    assert.throws(() => parseEnrollmentCreate({
      ...input,
      startDate,
    }));
  }

  assert.throws(() => parseEnrollmentCreate({
    ...input,
    clientId: 'invalido',
  }));
});

test('matrícula: rejeita campos de autoridade enviados pelo navegador', () => {
  for (const field of [
    'arenaId',
    'billingKind',
    'status',
    'version',
    'endDate',
  ]) {
    assert.throws(() => parseEnrollmentCreate({
      ...input,
      [field]: 'externo',
    }));
  }
});

test('matrícula: encerramento exige data e versão', () => {
  const result = parseEnrollmentEnd({
    endDate: '2026-12-31',
    expectedVersion: 1,
  });

  assert.equal(result.expectedVersion, 1);

  assert.equal(
    result.endDate.toISOString(),
    '2026-12-31T00:00:00.000Z'
  );

  assert.throws(() => parseEnrollmentEnd({
    endDate: '2026-12-31',
  }));

  assert.throws(() => parseEnrollmentEnd({
    endDate: '2026-12-31',
    expectedVersion: 0,
  }));
});

test('matrícula: consultas possuem filtros estritos', () => {
  const result = parseEnrollmentQuery({
    status: 'ENDED',
    clientId: input.clientId,
  });

  assert.equal(result.status, 'ENDED');
  assert.equal(result.clientId, input.clientId);

  assert.throws(() => parseEnrollmentQuery({
    status: 'INVALID',
  }));

  assert.throws(() => parseEnrollmentQuery({
    arenaId: randomUUID(),
  }));
});
