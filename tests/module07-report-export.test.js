import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildReportCsv,
  exportReport,
} from '../src/services/exportacaoRelatoriosService.js';

const report = {
  period: {
    from: '2026-12-01',
    to: '2026-12-31',
  },

  debts: {
    overdueAmount: '150.25',
    ranking: [
      {
        name: 'João; "Silva"',
        overdueAmount: '100.25',
      },
      {
        name: '=1+1',
        overdueAmount: '50.00',
      },
    ],
  },
};

test('exportação: resumo preserva valores e período', () => {
  const result = buildReportCsv(report);

  assert.ok(result.startsWith('\uFEFF'));

  assert.ok(result.includes(
    '"period.from";"2026-12-01"'
  ));

  assert.ok(result.includes(
    '"debts.overdueAmount";"150.25"'
  ));

  assert.ok(!result.includes('João'));
});

test('exportação: tabela preserva acentos e separadores', () => {
  const result = buildReportCsv(report, 'debts.ranking');

  assert.ok(result.includes('"name";"overdueAmount"'));

  assert.ok(result.includes(
    '"João; ""Silva""";"100.25"'
  ));
});

test('exportação: neutraliza fórmulas de planilha', () => {
  const result = buildReportCsv(report, 'debts.ranking');

  assert.ok(result.includes(
    '"\'=1+1";"50.00"'
  ));

  const negative = buildReportCsv({
    result: '-20.50',
  });

  assert.ok(negative.includes('"-20.50"'));
  assert.ok(!negative.includes('"\'-20.50"'));
});

test('exportação: não acessa propriedades herdadas', () => {
  assert.throws(
    () => buildReportCsv(report, 'constructor'),
    /inválida/
  );

  assert.throws(
    () => buildReportCsv(report, 'debts.toString'),
    /indisponível/
  );
});

test('exportação: não revela seções ausentes', () => {
  assert.throws(
    () => buildReportCsv(report, 'clients.privateData'),
    /indisponível/
  );
});

test('exportação: aceita lista vazia', () => {
  const result = buildReportCsv({
    products: [],
  }, 'products');

  assert.equal(result, '\uFEFF"registro"\r\n');
});

test('exportação: reutiliza filtros e autorização originais', async () => {
  const database = {};
  const actor = { arenaId: 'arena', userId: 'user' };

  const result = await exportReport(
    database,
    actor,

    async (db, currentActor, filters) => {
      assert.equal(db, database);
      assert.equal(currentActor, actor);

      assert.deepEqual(filters, {
        from: '2026-12-01',
        to: '2026-12-31',
      });

      return report;
    },

    {
      from: '2026-12-01',
      to: '2026-12-31',
      section: 'debts.ranking',
    }
  );

  assert.equal(result.section, 'debts.ranking');

  await assert.rejects(
    exportReport(
      database,
      actor,
      async () => {
        throw new Error('Acesso negado');
      }
    ),
    /Acesso negado/
  );
});
