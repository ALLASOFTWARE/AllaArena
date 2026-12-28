import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';
import { createCashRegister, openCashSession } from '../src/services/caixaService.js';
import { getSalesReport } from '../src/services/relatorioVendasService.js';
import { getFinancialReport } from '../src/services/relatorioFinanceiroService.js';
import { todayBrazil } from '../src/utils/mensalidade.js';

import * as sale from '../src/services/comandaService.js';
import * as stock from '../src/services/produtoService.js';

const rollback = new Error('Rollback sintético de relatório de vendas');

const cents = value => BigInt(value.replace('.', ''));

test('relatório de vendas: descontos proporcionais, Day Use, consumo e correções', async () => {
  assert.equal(process.env.NODE_ENV, 'test');

  const database = createDatabase(loadConfig().databaseUrl);

  try {
    const [destination] = await database.$queryRaw`
      SELECT current_database() AS db,
             current_user AS username,
             host(inet_server_addr()) AS address
    `;

    assert.equal(destination.db, 'alla_arena_test');
    assert.equal(destination.username, 'arena_test');
    assert.equal(destination.address, '127.0.0.1');

    await assert.rejects(database.$transaction(async tx => {
      const db = new Proxy(tx, {
        get(target, key) {
          if (key === '$transaction') return fn => fn(tx);
          const value = target[key];

          return typeof value === 'function'
            ? value.bind(target)
            : value;
        },
      });

      const suffix = randomUUID();

      const platform = await tx.platformUser.create({
        data: {
          name: 'Relatórios vendas',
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

      async function makeArena(n) {
        const result = await createArena(db, platform.id, {
          name: `Arena ${n}`,
          slug: `sales-report-${n}-${suffix}`,
          ownerName: 'Proprietário',
          ownerEmail: `${n}-${suffix}@example.invalid`,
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

      const date = todayBrazil();

      const today = date.toISOString().slice(0, 10);

      const tomorrow = new Date(
        date.getTime() + 86400000
      ).toISOString().slice(0, 10);

      const yesterday = new Date(
        date.getTime() - 86400000
      ).toISOString().slice(0, 10);

      const period = { from: today, to: today };

      const client = await tx.client.create({
        data: {
          arenaId: actor.arenaId,
          name: 'Cliente identificado',
          creditLimit: '1000.00',
        },
      });

      async function openCash(owner) {
        const register = await createCashRegister(db, owner, {
          name: 'Caixa',
        });

        return openCashSession(db, owner, {
          cashRegisterId: register.id,
          openingAmount: '0.00',
          openingKey: randomUUID(),
        });
      }

      await openCash(actor);
      await openCash(other);

      const category = await stock.createCategory(db, actor, {
        name: 'Produtos de teste',
      });

      async function createProduct(name, price) {
        return stock.createProduct(db, actor, {
          name,
          categoryId: category.id,
          unit: 'UN',
          salePrice: price,
          minimumStock: '1',
          initialStock: '20',
          operationKey: randomUUID(),
        });
      }

      const product = await createProduct('Produto principal', '30.00');

      const small = await createProduct('Produto unitário', '1.00');

      async function configureDayUse(owner, price) {
        const current = await sale.getDayUseSettings(db, owner);

        return sale.updateDayUseSettings(db, owner, {
          price,
          expectedVersion: current.version,
        });
      }

      let settings = await configureDayUse(actor, '20.00');

      async function openOrder(owner) {
        return sale.openOrder(db, owner, {
          kind: 'DIRECT',
          operationKey: randomUUID(),
        });
      }

      async function addProduct(order, productId, amount) {
        return sale.addItem(db, actor, order.id, {
          productId,
          quantity: amount,
          expectedVersion: order.version,
          operationKey: randomUUID(),
        });
      }

      async function addDayUse(owner, order, config, amount, day) {
        return sale.addDayUseItem(db, owner, order.id, {
          quantity: amount,
          date: day,
          startMinute: null,
          endMinute: null,
          expectedVersion: order.version,
          expectedSettingsVersion: config.version,
          operationKey: randomUUID(),
        });
      }

      // Venda mista:
      // Produtos R$ 60,00 + Day Use R$ 40,00.
      // Desconto R$ 10,00.
      // Líquido R$ 90,00.

      let mixed = await openOrder(actor);

      mixed = await addProduct(mixed, product.id, '2');

      mixed = await addDayUse(
        actor, mixed, settings, '2', today
      );

      mixed = await sale.closeOrder(db, actor, mixed.id, {
        expectedVersion: mixed.version,
        operationKey: randomUUID(),

        discount: {
          kind: 'FIXED',
          value: '10.00',
          reason: 'Teste rateio',
        },

        shares: [
          {
            clientId: client.id,
            amount: '60.00',
            payments: [],
            fiado: true,
          },
          {
            name: 'Avulso',
            amount: '30.00',
            payments: [
              { method: 'PIX', amount: '30.00' },
            ],
          },
        ],
      });

      assert.equal(mixed.total, '90.00');

      const first = await getSalesReport(db, actor, period);

      assert.equal(first.sales.grossAmount, '100.00');
      assert.equal(first.sales.discountAmount, '10.00');
      assert.equal(first.sales.netAmount, '90.00');

      assert.equal(first.products.grossAmount, '60.00');
      assert.equal(first.products.allocatedDiscountAmount, '6.00');
      assert.equal(first.products.attributedNetAmount, '54.00');

      assert.equal(first.dayUse.grossAmount, '40.00');
      assert.equal(first.dayUse.allocatedDiscountAmount, '4.00');
      assert.equal(first.dayUse.attributedNetAmount, '36.00');
      assert.equal(first.dayUse.participants, '2');

      // Fracionamento em centavos:
      // três itens de R$ 1,00 e desconto de R$ 0,01.

      settings = await configureDayUse(actor, '1.00');

      let rounding = await openOrder(actor);

      rounding = await addProduct(rounding, small.id, '1');
      rounding = await addProduct(rounding, small.id, '1');

      rounding = await addDayUse(
        actor, rounding, settings, '1', tomorrow
      );

      const firstId = [...rounding.items].sort(
        (a, b) => a.id.localeCompare(b.id)
      )[0].id;

      const selected = rounding.items.find(
        item => item.id === firstId
      );

      const dayUseWon = selected.itemKind === 'DAY_USE';

      rounding = await sale.closeOrder(db, actor, rounding.id, {
        expectedVersion: rounding.version,
        operationKey: randomUUID(),

        discount: {
          kind: 'FIXED',
          value: '0.01',
          reason: 'Teste de arredondamento',
        },

        shares: [{
          amount: '2.99',
          payments: [
            { method: 'PIX', amount: '2.99' },
          ],
        }],
      });

      assert.equal(rounding.total, '2.99');

      // Venda cancelada antes do fechamento.

      let canceled = await openOrder(actor);

      canceled = await addProduct(
        canceled, product.id, '1'
      );

      await sale.cancelOrder(db, actor, canceled.id, {
        expectedVersion: canceled.version,
        operationKey: randomUUID(),
      });

      // Venda corrigida integralmente.
      // Não deve permanecer nos relatórios de vendas válidas.

      let corrected = await openOrder(actor);

      corrected = await addProduct(
        corrected, product.id, '1'
      );

      corrected = await sale.closeOrder(db, actor, corrected.id, {
        expectedVersion: corrected.version,
        operationKey: randomUUID(),

        shares: [{
          clientId: client.id,
          amount: '30.00',
          payments: [],
          fiado: true,
        }],
      });

      const preview = await sale.getCorrectionPreview(
        db, actor, corrected.id
      );

      await sale.correctOrder(db, actor, corrected.id, {
        kind: 'REVERSE',
        reason: 'Teste de correção',
        expectedVersion: corrected.version,
        expectedRefundHash: preview.refundHash,
        operationKey: randomUUID(),
        keepTable: false,
        sessionId: null,
      });

      // Outra arena possui venda independente.

      const externalSettings = await configureDayUse(
        other, '80.00'
      );

      let external = await openOrder(other);

      external = await addDayUse(
        other, external, externalSettings, '1', today
      );

      await sale.closeOrder(db, other, external.id, {
        expectedVersion: external.version,
        operationKey: randomUUID(),

        shares: [{
          amount: '80.00',
          payments: [
            { method: 'PIX', amount: '80.00' },
          ],
        }],
      });

      const report = await getSalesReport(db, actor, period);

      assert.equal(report.sales.closedCount, 2);
      assert.equal(report.sales.grossAmount, '103.00');
      assert.equal(report.sales.discountAmount, '10.01');
      assert.equal(report.sales.netAmount, '92.99');
      assert.equal(report.sales.averageTicket, '46.50');

      assert.equal(report.products.grossAmount, '62.00');
      assert.equal(report.dayUse.grossAmount, '41.00');

      assert.equal(
        report.products.allocatedDiscountAmount,
        dayUseWon ? '6.00' : '6.01'
      );

      assert.equal(
        report.dayUse.allocatedDiscountAmount,
        dayUseWon ? '4.01' : '4.00'
      );

      // O rateio precisa reconciliar exatamente, em centavos.

      assert.equal(
        cents(report.products.attributedNetAmount) +
        cents(report.dayUse.attributedNetAmount),
        cents(report.sales.netAmount)
      );

      assert.equal(report.dayUse.participants, '3');

      assert.equal(
        report.dayUse.byUsageDate.find(row =>
          row.date === today
        ).participants,
        '2'
      );

      assert.equal(
        report.dayUse.byUsageDate.find(row =>
          row.date === tomorrow
        ).participants,
        '1'
      );

      assert.equal(report.products.items.length, 2);

      assert.equal(
        report.products.items.find(row =>
          row.productId === product.id
        ).quantity,
        '2.000'
      );

      // Consumo individual é diferente de recebimento.

      assert.equal(
        report.consumption.clients.find(row =>
          row.clientId === client.id
        ).netAmount,
        '60.00'
      );

      assert.equal(
        report.consumption.anonymous.netAmount,
        '32.99'
      );

      const financial = await getFinancialReport(
        db, actor, period
      );

      assert.equal(financial.sales.totalAmount, '92.99');
      assert.equal(financial.receipts.netAmount, '32.99');

      // Isolamento e período.

      const outside = await getSalesReport(db, other, period);

      assert.equal(outside.sales.netAmount, '80.00');
      assert.equal(outside.dayUse.participants, '1');
      assert.equal(outside.products.items.length, 0);

      const empty = await getSalesReport(db, actor, {
        from: yesterday,
        to: yesterday,
      });

      assert.equal(empty.sales.netAmount, '0.00');
      assert.equal(empty.dayUse.participants, '0');
      assert.equal(empty.products.items.length, 0);

      // Permissões gerenciais e privacidade dos clientes.

      async function limitedUser(kind) {
        const role = await tx.role.findUniqueOrThrow({
          where: {
            arenaId_kind: {
              arenaId: actor.arenaId,
              kind,
            },
          },
        });

        await tx.rolePermission.create({
          data: {
            arenaId: actor.arenaId,
            roleId: role.id,
            permission: 'sales.read',
          },
        });

        const user = await tx.user.create({
          data: {
            arenaId: actor.arenaId,
            roleId: role.id,
            name: kind,
            email: `${kind}-${suffix}@example.invalid`,
            passwordHash: 'sintetico',
          },
        });

        return {
          arenaId: actor.arenaId,
          userId: user.id,
        };
      }

      const finance = await limitedUser('FINANCE');

      const restricted = await getSalesReport(
        db, finance, period
      );

      assert.equal(restricted.sales.netAmount, '92.99');
      assert.equal(restricted.consumption, undefined);

      const waiter = await limitedUser('WAITER');

      await assert.rejects(
        getSalesReport(db, waiter, period),
        /Acesso negado/
      );

      await assert.rejects(
        getSalesReport(db, {
          arenaId: other.arenaId,
          userId: actor.userId,
        }, period),
        /Acesso negado/
      );

      await tx.$executeRawUnsafe(
        'SET CONSTRAINTS ALL IMMEDIATE'
      );

      throw rollback;

    }, {
      isolationLevel: 'ReadCommitted',
      timeout: 90000,
    }), error => error === rollback);

  } finally {
    await database.$disconnect();
  }
});
