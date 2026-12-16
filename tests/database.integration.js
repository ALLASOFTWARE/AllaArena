import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config/env.js';

test('PostgreSQL de testes responde a SELECT 1 via Prisma', async () => {
  const config = loadConfig({ ...process.env, NODE_ENV: 'test' });
  const { PrismaClient } = await import('@prisma/client');
  const { PrismaPg } = await import('@prisma/adapter-pg');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) });
  try {
    const rows = await prisma.$queryRaw`SELECT 1 AS value`;
    assert.equal(rows[0].value, 1);
  } finally { await prisma.$disconnect(); }
});
