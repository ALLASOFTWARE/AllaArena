import test from 'node:test';
import assert from 'node:assert/strict';

import {
  runExpenseGeneration,
} from '../src/services/recorrenciaDespesaJob.js';

test('job continua processando após falha individual', async () => {
  const rules = [
    { id: 'a', arenaId: 'arena-a' },
    { id: 'b', arenaId: 'arena-b' },
    { id: 'c', arenaId: 'arena-c' },
  ];

  const db = {
    expenseRule: {
      findMany: async () => rules,
    },
  };

  const processed = [];
  const errors = [];

  const result = await runExpenseGeneration(db, {
    logger: {
      error: (...args) => errors.push(args),
    },

    generateRule: async (_, arenaId, id) => {
      processed.push({ arenaId, id });

      if (id === 'b') {
        throw new Error('Falha sintética');
      }

      return {
        generatedOccurrences: 2,
        generatedPayables: 1,
      };
    },
  });

  assert.equal(processed.length, 3);
  assert.equal(errors.length, 1);

  assert.deepEqual(result, {
    processedRules: 3,
    generatedOccurrences: 4,
    generatedPayables: 2,
    failures: 1,
  });
});

test('job respeita pedido de encerramento', async () => {
  let stopped = false;

  const db = {
    expenseRule: {
      findMany: async () => [
        { id: 'a', arenaId: 'arena-a' },
        { id: 'b', arenaId: 'arena-b' },
      ],
    },
  };

  const result = await runExpenseGeneration(db, {
    shouldStop: () => stopped,

    generateRule: async () => {
      stopped = true;

      return {
        generatedOccurrences: 1,
        generatedPayables: 1,
      };
    },
  });

  assert.equal(result.processedRules, 1);
});