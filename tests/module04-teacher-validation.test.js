import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseTeacher,
  parseTeacherQuery,
} from '../src/validators/professorValidator.js';

test('professor: cadastro exige apenas nome', () => {
  assert.deepEqual(parseTeacher({ name: '  João  ' }), {
    name: 'João',
    phone: null,
    note: null,
  });

  assert.throws(() => parseTeacher({ name: ' ' }));
});

test('professor: telefone normalizado e observação opcional', () => {
  assert.equal(parseTeacher({
    name: 'Maria',
    phone: '(83) 99999-1234',
    note: '',
  }).phone, '83999991234');

  assert.throws(() => parseTeacher({
    name: 'Maria',
    phone: '123',
  }));
});

test('professor: rejeita campos de autoridade externa', () => {
  for (const field of ['arenaId', 'id', 'userId', 'password']) {
    assert.throws(() => parseTeacher({
      name: 'Professor',
      [field]: 'indevido',
    }));
  }
});

test('professor: edição exige versão e situação', () => {
  const result = parseTeacher({
    name: 'Professor',
    active: false,
    expectedVersion: 1,
  }, true);

  assert.equal(result.active, false);

  assert.throws(() => parseTeacher({
    name: 'Professor',
    active: false,
  }, true));
});

test('professor: consulta possui filtros estritos', () => {
  assert.equal(parseTeacherQuery().status, 'ACTIVE');

  assert.throws(() => parseTeacherQuery({
    status: 'INVALID',
  }));

  assert.throws(() => parseTeacherQuery({
    arenaId: 'indevido',
  }));
});
