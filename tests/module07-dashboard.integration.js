import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';

import { getDashboard } from '../src/services/dashboardService.js';
import { todayBrazil } from '../src/utils/mensalidade.js';

import * as sales from '../src/services/comandaService.js';
import * as stock from '../src/services/produtoService.js';
import * as association from '../src/services/associacaoService.js';

import {
  createCashRegister,
  openCashSession,
} from '../src/services/caixaService.js';

import {
  createExpenseCategory,
  createPayable,
} from '../src/services/contaPagarService.js';

import { payExpense } from '../src/services/pagamentoDespesaService.js';

const rollback = new Error('Rollback sintético dashboard');

test('dashboard: indicadores, valores exatos, permissões e isolamento', async () => {
  assert.equal(process.env.NODE_ENV, 'test');

  const config = loadConfig();
  const database = createDatabase(config.databaseUrl);

  try {
    const [destination] = await database.$queryRaw`
      SELECT current_database() AS db,
        current_user AS username,
        host(inet_server_addr()) AS address
    `;

    assert.equal(destination.db, 'alla_arena_test');
    assert.equal(destination.username, 'arena_test');
    assert.equal(destination.address, '127.0.0.1');

    await assert.rejects(
      database.$transaction(async tx => {
        const db = new Proxy(tx, {
          get(target, key) {
            if (key === '$transaction') return fn => fn(tx);

            const value = target[key];

            return typeof value === 'function'
              ? value.bind(target) : value;
          },
        });

        const suffix = randomUUID();
        const today = todayBrazil().toISOString().slice(0, 10);

        const platform = await tx.platformUser.create({
          data: {
            name: 'Dashboard teste',
            email: `${suffix}@example.invalid`,
            passwordHash: 'sintetico',
          },
        });

        const plan = await createPlan(db, platform.id, {
          name: `Plano ${suffix}`,
          amount: '100.00',
          trialDays: 0,
          toleranceDays: 0,
          userLimit: 10,
          courtLimit: 5,
        });

        async function makeArena(name) {
          const result = await createArena(db, platform.id, {
            name: `Arena ${name}`,
            slug: `dashboard-${name}-${suffix}`,
            ownerName: 'Proprietário',
            ownerEmail: `${name}-${suffix}@example.invalid`,
            ownerPassword: 'Senha sintética exclusiva de teste',
          });

          await assignSubscription(db, platform.id, result.arena.id, {
            versionId: plan.versions[0].id,
            status: 'ACTIVE',
          });

          return {
            arenaId: result.arena.id,
            userId: result.owner.id,
          };
        }

        const actor = await makeArena('principal');
        const other = await makeArena('externa');

        const client = await tx.client.create({
          data: {
            arenaId: actor.arenaId,
            name: 'Cliente teste',
            creditLimit: '100.00',
          },
        });

        const register = await createCashRegister(db, actor, {
          name: 'Caixa principal',
        });

        await openCashSession(db, actor, {
          cashRegisterId: register.id,
          openingAmount: '0.00',
          openingKey: randomUUID(),
        });

        // Venda de R$ 20: recebe R$ 12 e deixa R$ 8 no fiado.

        const category = await stock.createCategory(db, actor, {
          name: 'Bebidas',
        });

        const product = await stock.createProduct(db, actor, {
          name: 'Produto teste',
          categoryId: category.id,
          unit: 'UN',
          salePrice: '20.00',
          initialStock: '1',
          minimumStock: '1',
          operationKey: randomUUID(),
        });

        let sale = await sales.openOrder(db, actor, {
          kind: 'DIRECT',
          operationKey: randomUUID(),
        });

        sale = await sales.addItem(db, actor, sale.id, {
          productId: product.id,
          quantity: '1',
          expectedVersion: sale.version,
          operationKey: randomUUID(),
        });

        await sales.closeOrder(db, actor, sale.id, {
          expectedVersion: sale.version,
          operationKey: randomUUID(),
          shares: [{
            clientId: client.id,
            amount: '20.00',
            fiado: true,
            payments: [{
              method: 'PIX',
              amount: '12.00',
            }],
          }],
        });

        // Despesa de R$ 10 com pagamento parcial de R$ 5.

        const expenseCategory = await createExpenseCategory(db, actor, {
          name: 'Energia',
        });

        const expense = await createPayable(db, actor, {
          categoryId: expenseCategory.id,
          description: 'Despesa teste',
          amount: '10.00',
          competenceDate: today,
          operationKey: randomUUID(),
        });

        await payExpense(db, actor, {
          source: 'EXTERNAL',
          method: 'PIX',
          paidDate: today,
          operationKey: randomUUID(),
          allocations: [{
            payableId: expense.id,
            amount: '5.00',
          }],
        });

        // Associação: gera mensalidade inicial de R$ 30.

        const membershipPlan = await association.createPlan(db, actor, {
          name: 'Plano mensal',
          amount: '60.00',
          dueDay: 10,
        });

        const group = await association.createGroup(db, actor, {
          name: 'Grupo teste',
          planId: membershipPlan.id,
          schedules: [{
            weekDay: 1,
            startMinute: 1080,
            endMinute: 1200,
          }],
        });

        await association.createMember(db, actor, {
          clientId: client.id,
          groupId: group.id,
          startsOn: today,
          firstMonthAmount: '30.00',
        });

        // Confere os indicadores do proprietário.

        const period = { from: today, to: today };

        const result = await getDashboard(db, actor, period);

        assert.equal(result.sales.totalAmount, '20.00');
        assert.equal(result.sales.closedCount, 1);
        assert.equal(result.receipts.netAmount, '12.00');
        assert.equal(result.expenses.netAmount, '5.00');
        assert.equal(result.financialResult, '7.00');

        assert.equal(result.receivables.outstandingAmount, '38.00');
        assert.equal(result.credit.outstandingAmount, '8.00');
        assert.equal(result.membershipCharges.outstandingAmount, '30.00');
        assert.equal(result.payables.outstandingAmount, '5.00');

        assert.equal(result.associations.activeMembers, 1);
        assert.equal(result.cash.openCount, 1);
        assert.equal(result.stock.lowCount, 1);
        assert.equal(result.stock.alerts[0].quantity, '0.000');

        // Outra arena não recebe os dados da principal.

        const external = await getDashboard(db, other, period);

        assert.equal(external.sales.totalAmount, '0.00');
        assert.equal(external.receipts.netAmount, '0.00');
        assert.equal(external.receivables.outstandingAmount, '0.00');
        assert.equal(external.cash.openCount, 0);
        assert.equal(external.associations.activeMembers, 0);

        // Funcionário pode consultar vendas e o próprio caixa,
        // mas não os indicadores financeiros protegidos.

        const role = await tx.role.findUniqueOrThrow({
          where: {
            arenaId_kind: {
              arenaId: actor.arenaId,
              kind: 'WAITER',
            },
          },
        });

        const waiter = await tx.user.create({
          data: {
            arenaId: actor.arenaId,
            roleId: role.id,
            name: 'Garçom teste',
            email: `waiter-${suffix}@example.invalid`,
            passwordHash: 'sintetico',
          },
        });

        await tx.rolePermission.createMany({
          data: ['sales.read', 'cash.read'].map(permission => ({
            arenaId: actor.arenaId,
            roleId: role.id,
            permission,
          })),
          skipDuplicates: true,
        });

        const limited = await getDashboard(db, {
          arenaId: actor.arenaId,
          userId: waiter.id,
        }, period);

        assert.equal(limited.sales.totalAmount, '20.00');
        assert.equal(limited.cash.scope, 'OWN');
        assert.equal(limited.cash.openCount, 0);

        for (const field of [
          'receipts', 'expenses', 'financialResult',
          'receivables', 'payables', 'credit',
          'membershipCharges', 'associations', 'stock',
        ]) {
          assert.equal(limited[field], undefined);
        }

        await assert.rejects(
          getDashboard(db, actor, {
            from: today,
            to: '2000-01-01',
          }),
          /período válido/
        );

        await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;

        throw rollback;

      }, {
        timeout: 60000,
        isolationLevel: 'ReadCommitted',
      }),

      error => error === rollback
    );

  } finally {
    await database.$disconnect();
  }
});
