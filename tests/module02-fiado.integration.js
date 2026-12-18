import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';
import { createCashRegister, openCashSession } from '../src/services/caixaService.js';
import {
  createManualCharge, cancelManualCharge, getChargeSummary,
} from '../src/services/cobrancaService.js';
import { receivePayment } from '../src/services/pagamentoService.js';

const rollback = new Error('rollback dos dados sintéticos de fiado');

test('Fiado: limite, centavos, recebimentos, cancelamento, idempotência e isolamento', async () => {
  assert.equal(process.env.NODE_ENV, 'test');
  const config = loadConfig();
  const database = new PrismaClient({
    adapter: new PrismaPg({ connectionString: config.databaseUrl }),
  });

  try {
    const [destination] = await database.$queryRaw`
      SELECT current_database() AS db, current_user AS username,
             host(inet_server_addr()) AS address
    `;
    assert.equal(destination.db, 'alla_arena_test');
    assert.equal(destination.username, 'arena_test');
    assert.equal(destination.address, '127.0.0.1');

    await assert.rejects(database.$transaction(async tx => {
      // Mantém todas as operações sintéticas dentro de uma transação
      // que será revertida ao final. Este teste não simula concorrência real.
      const db = new Proxy(tx, {
        get(target, key) {
          if (key === '$transaction') return fn => fn(tx);
          const value = target[key];
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
      const suffix = randomUUID();
      const platform = await tx.platformUser.create({
        data: {
          name: 'Teste fiado',
          email: `${suffix}@example.invalid`,
          passwordHash: 'sintetico',
        },
      });
      const plan = await createPlan(db, platform.id, {
        name: `Plano fiado ${suffix}`,
        amount: '100.00',
        trialDays: 0,
        toleranceDays: 0,
        userLimit: 10,
        courtLimit: 5,
      });
      const result = await createArena(db, platform.id, {
        name: 'Arena teste fiado',
        slug: `fiado-${suffix}`,
        ownerName: 'Proprietário',
        ownerEmail: `owner-${suffix}@example.invalid`,
        ownerPassword: 'Senha sintética exclusiva de teste',
      });
      await assignSubscription(db, platform.id, result.arena.id, {
        versionId: plan.versions[0].id,
        status: 'ACTIVE',
      });
      const actor = { arenaId: result.arena.id, userId: result.owner.id };
      const debtor = await tx.client.create({
        data: { arenaId: actor.arenaId, name: 'Limitado', creditLimit: '200.00' },
      });

      const input = (amount, clientId = debtor.id) => ({
        clientId,
        description: 'Consumo sintético',
        amount,
        competenceDate: '2000-01-01',
        operationKey: randomUUID(),
      });

      const firstInput = input('150.00');
      const first = await createManualCharge(db, actor, firstInput);

      // O cliente tem R$ 50 de capacidade: exceder por um centavo falha.
      const rejected = input('50.01');
      await assert.rejects(createManualCharge(db, actor, rejected), /Limite de fiado excedido/);
      assert.equal(await tx.chargeOrigin.count({
        where: { arenaId: actor.arenaId, operationKey: rejected.operationKey },
      }), 0);
      assert.equal(await tx.charge.count({
        where: { arenaId: actor.arenaId, clientId: debtor.id },
      }), 1);

      const exact = await createManualCharge(db, actor, input('50.00'));
      await assert.rejects(createManualCharge(db, actor, input('0.01')), /Limite de fiado excedido/);

      // Uma operação já registrada é retornada, mesmo quando o limite está cheio.
      assert.equal((await createManualCharge(db, actor, firstInput)).id, first.id);

      // Cancelamento devolve capacidade.
      await cancelManualCharge(db, actor, exact.id, {
        cancelKey: randomUUID(),
        cancelReason: 'Teste de capacidade',
      });
      assert.equal((await getChargeSummary(db, actor, { clientId: debtor.id })).nonMonthlyOutstandingAmount, '150.00');

      // Recebimento parcial devolve exatamente o valor recebido ao limite.
      const register = await createCashRegister(db, actor, { name: 'Caixa fiado' });
      const session = await openCashSession(db, actor, {
        cashRegisterId: register.id,
        openingAmount: '0',
        openingKey: randomUUID(),
      });
      await receivePayment(db, actor, {
        sessionId: session.id,
        payerClientId: debtor.id,
        method: 'PIX',
        amount: '40.00',
        tenderedAmount: '40.00',
        changeAmount: '0.00',
        operationKey: randomUUID(),
        allocations: [{ chargeId: first.id, amount: '40.00' }],
      });
      assert.equal((await getChargeSummary(db, actor, { clientId: debtor.id })).nonMonthlyOutstandingAmount, '110.00');
      const next = await createManualCharge(db, actor, input('90.00'));
      assert.equal(next.outstandingAmount, '90.00');

      // Reduzir o limite não cancela nem altera dívidas existentes.
      await tx.client.update({
        where: { id: debtor.id },
        data: { creditLimit: '100.00' },
      });
      await assert.rejects(createManualCharge(db, actor, input('0.01')), /Limite de fiado excedido/);
      assert.equal((await getChargeSummary(db, actor, { clientId: debtor.id })).nonMonthlyOutstandingAmount, '200.00');
      await receivePayment(db, actor, {
        sessionId: session.id,
        payerClientId: debtor.id,
        method: 'PIX',
        amount: '110.00',
        tenderedAmount: '110.00',
        changeAmount: '0.00',
        operationKey: randomUUID(),
        allocations: [{ chargeId: first.id, amount: '110.00' }],
      });
      await createManualCharge(db, actor, input('10.00'));
      assert.equal((await getChargeSummary(db, actor, { clientId: debtor.id })).nonMonthlyOutstandingAmount, '100.00');

      // Limites zero e nulo têm significados diferentes.
      const zero = await tx.client.create({
        data: { arenaId: actor.arenaId, name: 'Sem crédito', creditLimit: '0.00' },
      });
      await assert.rejects(createManualCharge(db, actor, input('0.01', zero.id)), /Limite de fiado excedido/);
      const unlimited = await tx.client.create({
        data: { arenaId: actor.arenaId, name: 'Livre', creditLimit: null },
      });
      await createManualCharge(db, actor, input('9999.99', unlimited.id));

      const externalArena = await tx.arena.create({
        data: { name: 'Externa teste', slug: `externa-${suffix}` },
      });
      const external = await tx.client.create({
        data: { arenaId: externalArena.id, name: 'Externo' },
      });
      await assert.rejects(createManualCharge(db, actor, input('1.00', external.id)), /Cliente não encontrado/);

      // Verifica as constraints diferidas antes do rollback.
      await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
      throw rollback;
    }, { timeout: 60000, isolationLevel: 'ReadCommitted' }), error => error === rollback);
  } finally {
    await database.$disconnect();
  }
});