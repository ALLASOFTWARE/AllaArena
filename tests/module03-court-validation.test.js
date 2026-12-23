import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseCourt,
  parseCourtQuery,
} from '../src/validators/quadraValidator.js';

const input = {
  name: 'Quadra 1',
  modalities: ['Beach Tennis', 'Futevôlei'],
  hourlyRate: '60.50',
};

test('quadras: conserva valor e modalidades', () => {
  assert.deepEqual(
    parseCourt(input),
    input
  );

  assert.equal(
    parseCourt({
      ...input,
      hourlyRate: '0.00',
    }).hourlyRate,
    '0.00'
  );
});

test('quadras: rejeita valores e campos indevidos', () => {
  for (const change of [
    { hourlyRate: 60.50 },
    { hourlyRate: '-1.00' },
    { modalities: [] },
    { modalities: ['Beach Tennis', 'beach tennis'] },
    { name: '' },
    { arenaId: 'externa' },
  ]) {
    assert.throws(() =>
      parseCourt({ ...input, ...change })
    );
  }
});

test('quadras: edição exige situação e versão', () => {
  assert.throws(() =>
    parseCourt(input, true)
  );

  assert.equal(
    parseCourt({
      ...input,
      active: false,
      expectedUpdatedAt: new Date().toISOString(),
    }, true).active,
    false
  );
});

test('quadras: filtros estritos', () => {
  assert.equal(parseCourtQuery().status, 'ACTIVE');

  assert.equal(
    parseCourtQuery({ status: 'ALL' }).status,
    'ALL'
  );

  assert.throws(() =>
    parseCourtQuery({ arenaId: 'externa' })
  );

  assert.throws(() =>
    parseCourtQuery({ status: 'INVALID' })
  );
});
