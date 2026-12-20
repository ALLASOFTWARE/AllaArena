import test from 'node:test';
import assert from 'node:assert/strict';
import { requireFiadoCapacity } from '../src/services/fiadoService.js';

const input = { arenaId: 'arena', clientId: 'client', amount: '50.01' };
function mockTx(client, exceeded) {
  const calls = [];
  return {
    calls,
    async $queryRaw(parts, ...values) {
      calls.push({ sql: parts.join('?'), values });
      return calls.length === 1
        ? client ? [client] : []
        : [{ exceeded }];
    },
  };
}

test('fiado: bloqueia a linha do cliente e mantém escopo, categorias e alocações na consulta', async () => {
  const tx = mockTx({ id: 'client', active: true, creditLimit: '200.00' }, false);
  const client = await requireFiadoCapacity(tx, input);
  assert.equal(client.id, 'client');
  assert.equal(tx.calls.length, 2);
  assert.match(tx.calls[0].sql, /FOR UPDATE/);
  assert.deepEqual(tx.calls[0].values, ['arena', 'client']);
  assert.match(tx.calls[1].sql, /c\."arenaId" = \?/);
  assert.match(tx.calls[1].sql, /c\."clientId" = \?/);
  assert.match(tx.calls[1].sql, /c\."status" = 'ACTIVE'/);
  assert.match(tx.calls[1].sql, /NOT IN \('MEMBERSHIP', 'TUITION'\)/);
  assert.match(tx.calls[1].sql, /SUM\(pa\."netAmount"\)/);
  assert.match(tx.calls[1].sql, /pa\."arenaId" = c\."arenaId"/);
  assert.match(tx.calls[1].sql, /PaymentAllocationBalance/);
  assert.deepEqual(tx.calls[1].values, ['50.01', '200.00', 'arena', 'client']);
});

test('fiado: nulo é ilimitado, zero é restritivo e erros não são ignorados', async () => {
  const unlimited = mockTx({ id: 'client', active: true, creditLimit: null });
  await requireFiadoCapacity(unlimited, input);
  assert.equal(unlimited.calls.length, 1);

  await assert.rejects(requireFiadoCapacity(mockTx({ id: 'client', active: true, creditLimit: '0.00' }, true), input), /Limite de fiado excedido/);
  await assert.rejects(requireFiadoCapacity(mockTx({ id: 'client', active: true, creditLimit: '200.00' }, true), input), /Limite de fiado excedido/);
  await assert.rejects(requireFiadoCapacity(mockTx({ id: 'client', active: true, creditLimit: '200.00' }), input), /Não foi possível validar/);
  await assert.rejects(requireFiadoCapacity(mockTx(null), input), /Cliente não encontrado/);
  await assert.rejects(requireFiadoCapacity(mockTx({ id: 'client', active: false, creditLimit: null }), input), /Cliente inativo/);
});
