import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { loadConfig } from '../src/config/env.js';
import { consumeLoginAttempt } from '../src/services/authThrottleService.js';

test('onze conexões independentes compartilham o limite de dez tentativas', async () => {
  const config = loadConfig({ ...process.env, NODE_ENV: 'test' });
  const { PrismaClient } = await import('@prisma/client');
  const { PrismaPg } = await import('@prisma/adapter-pg');
  const clients = Array.from({ length: 11 }, () => new PrismaClient({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) }));
  const input = { ip: `teste-${randomUUID()}`, slug: `teste-${randomUUID()}`, email: 'teste@example.invalid' };
  try {
    const pids = await Promise.all(clients.map(client => client.$queryRaw`SELECT pg_backend_pid() AS pid`));
    assert.equal(new Set(pids.map(rows => rows[0].pid)).size, clients.length);
    const results = await Promise.all(clients.map(client => consumeLoginAttempt(client, input)));
    assert.equal(results.filter(Boolean).length, 10);
    assert.equal(results.filter(value => !value).length, 1);
  } finally { await Promise.all(clients.map(client => client.$disconnect())); }
});
