import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, validateDatabaseUrl } from '../src/config/env.js';

const valid = { NODE_ENV: 'test', PORT: '3001', CORS_ORIGIN: 'http://127.0.0.1:5173', DATABASE_URL: 'postgresql://test:fake@127.0.0.1:5432/alla_arena_test' };
test('configuração válida é carregada', () => assert.equal(loadConfig(valid).port, 3001));
test('campos e modos inválidos são recusados', () => {
  for (const change of [{ DATABASE_URL: '' }, { PORT: '0' }, { PORT: 'abc' }, { CORS_ORIGIN: 'http://x/path' }, { NODE_ENV: 'production' }])
    assert.throws(() => loadConfig({ ...valid, ...change }));
});
test('teste recusa desenvolvimento, produção e redirecionamentos de conexão', () => {
  for (const value of [
    'postgresql://test:fake@127.0.0.1:5432/alla_arena',
    'postgresql://test:fake@production.example:5432/alla_arena_test',
    'postgresql://test:fake@127.0.0.1:5432/alla_arena_test?host=production.example',
    'postgresql://test:fake@127.0.0.1:5432/sistema_saas',
    'postgresql://test:fake@127.0.0.1:5432/alla_arena_test#fragment',
  ]) assert.throws(() => validateDatabaseUrl(value, 'test'));
});
test('desenvolvimento não pode apontar ao banco de testes', () => assert.throws(() => loadConfig({ ...valid, NODE_ENV: 'development' })));
