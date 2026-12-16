import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/http/app.js';

async function withServer(database, action) {
  const app = createApp({ config: { corsOrigin: 'http://127.0.0.1:5173' }, database, logger: { error() {} } });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try { await action(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}
const fakeDb = { $queryRaw: async () => [{ '?column?': 1 }] };
test('aplicação inicia e responde à verificação da API', async () => withServer(fakeDb, async base => {
  const response = await fetch(`${base}/health`, { headers: { Origin: 'http://127.0.0.1:5173' } });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://127.0.0.1:5173');
}));
test('rota inexistente responde 404', async () => withServer(fakeDb, async base => assert.equal((await fetch(`${base}/inexistente`)).status, 404)));
test('erros de JSON passam pelo tratamento centralizado', async () => withServer(fakeDb, async base => {
  const response = await fetch(`${base}/health`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'JSON inválido' });
}));
test('falha do banco retorna 503 sem expor detalhes', async () => withServer({ $queryRaw: async () => { throw new Error('segredo'); } }, async base => {
  const response = await fetch(`${base}/health/database`);
  assert.equal(response.status, 503);
  assert.doesNotMatch(await response.text(), /segredo/);
}));
