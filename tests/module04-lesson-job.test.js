import test from 'node:test';
import assert from 'node:assert/strict';

import {
  runLessonGeneration,
} from '../src/services/mensalidadeJob.js';

const enrollments = [
  { id: 'matricula-1', arenaId: 'arena-1' },
  { id: 'matricula-2', arenaId: 'arena-1' },
];

test('job de aulas: falha individual não impede outras matrículas', async () => {
  const errors = [];

  const db = {
    lessonEnrollment: {
      async findMany(query) {
        assert.equal(query.where.billingKind, 'MONTHLY');
        assert.equal(query.where.status.not, 'CANCELED');
        assert.ok(query.where.startDate.lte instanceof Date);
        assert.equal(query.take, 50);

        return enrollments;
      },
    },
  };

  const result = await runLessonGeneration(db, {
    logger: {
      error: (...args) => errors.push(args),
    },

    generate: async (_, arenaId, enrollmentId) => {
      assert.equal(arenaId, 'arena-1');

      if (enrollmentId === 'matricula-1') {
        throw new Error('Falha sintética');
      }

      return 2;
    },
  });

  assert.deepEqual(result, {
    processed: 2,
    generated: 2,
    failures: 1,
  });

  assert.equal(errors.length, 1);
});

test('job de aulas: respeita solicitação de encerramento', async () => {
  let stopped = false;

  const db = {
    lessonEnrollment: {
      async findMany() {
        return enrollments;
      },
    },
  };

  const result = await runLessonGeneration(db, {
    shouldStop: () => stopped,

    generate: async () => {
      stopped = true;
      return 1;
    },
  });

  assert.deepEqual(result, {
    processed: 1,
    generated: 1,
    failures: 0,
  });
});
