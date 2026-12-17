import test from 'node:test';
import assert from 'node:assert/strict';
import { bootstrapPlatformUser } from '../src/services/plataformaBootstrapService.js';

test('bootstrap cria e audita o primeiro superadmin em transação sem retornar hash', async () => {
  const events = [];
  const tx = { $executeRaw: async () => events.push('lock'),
    platformUser: { count: async () => 0, create: async ({ data, select }) => {
      assert.notEqual(data.passwordHash, 'senha sintética longa');
      assert.equal(select.passwordHash, undefined);
      return { id: '1', name: data.name, email: data.email };
    } }, auditEvent: { create: async ({ data }) => events.push(data.action) } };
  const result = await bootstrapPlatformUser({ $transaction: fn => fn(tx) }, { name: ' Teste ', email: 'A@EXAMPLE.INVALID', password: 'senha sintética longa' });
  assert.deepEqual(events, ['lock', 'BOOTSTRAP']);
  assert.deepEqual(result, { id: '1', name: 'Teste', email: 'a@example.invalid' });
});

test('bootstrap recusa quando já existe usuário de plataforma', async () => {
  const tx = { $executeRaw: async () => {}, platformUser: { count: async () => 1 } };
  await assert.rejects(bootstrapPlatformUser({ $transaction: fn => fn(tx) }, { name: 'Teste', email: 'a@example.invalid', password: 'senha sintética longa' }), /Bootstrap indisponível/);
});
