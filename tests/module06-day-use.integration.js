import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';
import { createCashRegister, openCashSession } from '../src/services/caixaService.js';
import { getCharge } from '../src/services/cobrancaService.js';

import * as sale from '../src/services/comandaService.js';
import * as stock from '../src/services/produtoService.js';

test('Day Use: configuração, venda, comanda, estoque, fiado e reabertura', async () => {
  assert.equal(process.env.NODE_ENV, 'test');

  const database = createDatabase(loadConfig().databaseUrl);
  const rollback = new Error('Rollback Day Use');

  try {
    const [dest] = await database.$queryRaw`
      SELECT current_database() AS db,
             current_user AS username,
             host(inet_server_addr()) AS address
    `;

    assert.equal(dest.db, 'alla_arena_test');
    assert.equal(dest.username, 'arena_test');
    assert.equal(dest.address, '127.0.0.1');

    await assert.rejects(database.$transaction(async tx => {

      const db = new Proxy(tx, {
        get(target, key) {
          if (key === '$transaction') return fn => fn(tx);

          const value = target[key];

          return typeof value === 'function'
            ? value.bind(target) : value;
        },
      });

      const suffix = randomUUID();

      const platform = await tx.platformUser.create({
        data: {
          name: 'Teste Day Use',
          email: suffix + '@example.invalid',
          passwordHash: 'sintetico',
        },
      });

      const plan = await createPlan(db, platform.id, {
        name: 'Plano ' + suffix,
        amount: '100.00',
        trialDays: 0,
        toleranceDays: 0,
        userLimit: 10,
        courtLimit: 5,
      });

      async function arena(letter) {
        const result = await createArena(db, platform.id, {
          name: 'Arena ' + letter,
          slug: 'day-use-' + letter + '-' + suffix,
          ownerName: 'Dono',
          ownerEmail: letter + '-' + suffix + '@example.invalid',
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

      const actor = await arena('a');
      const other = await arena('b');

      let settings = await sale.getDayUseSettings(db, actor);

      assert.equal(settings.price, null);

      settings = await sale.updateDayUseSettings(db, actor, {
        price: '20.00',
        expectedVersion: settings.version,
      });

      assert.equal(settings.price, '20.00');

      assert.equal(
        (await sale.getDayUseSettings(db, other)).price,
        null
      );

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
          name: 'Garçom',
          email: 'waiter-' + suffix + '@example.invalid',
          passwordHash: 'sintetico',
        },
      });

      await tx.rolePermission.createMany({
        data: ['sales.read', 'sales.edit'].map(permission => ({
          arenaId: actor.arenaId,
          roleId: role.id,
          permission,
        })),
        skipDuplicates: true,
      });

      const operator = {
        arenaId: actor.arenaId,
        userId: waiter.id,
      };

      await assert.rejects(
        sale.updateDayUseSettings(db, operator, {
          price: '10.00',
          expectedVersion: settings.version,
        }),
        /Acesso negado/
      );

      let direct = await sale.openOrder(db, actor, {
        kind: 'DIRECT',
        operationKey: randomUUID(),
      });

      let tab = await sale.openOrder(db, actor, {
        kind: 'TAB',
        name: 'Day Use e consumo',
        operationKey: randomUUID(),
      });

      const input = {
        quantity: '3',
        date: '2026-12-26',
        startMinute: 480,
        endMinute: 720,
        expectedVersion: direct.version,
        expectedSettingsVersion: settings.version,
        operationKey: randomUUID(),
      };

      await assert.rejects(
        sale.addDayUseItem(db, operator, direct.id, {
          ...input,
          unitPriceOverride: '10.00',
        }),
        /Alteração de preço não autorizada/
      );

      await assert.rejects(
        sale.addDayUseItem(db, other, direct.id, input),
        /Comanda não encontrada/
      );

      direct = await sale.addDayUseItem(
        db, operator, direct.id, input
      );

      assert.equal(direct.total, '60.00');
      assert.equal(direct.items[0].itemKind, 'DAY_USE');
      assert.equal(direct.items[0].productId, null);
      assert.equal(direct.stockWarnings.length, 0);

      const repeated = await sale.addDayUseItem(
        db, operator, direct.id, input
      );

      assert.equal(repeated.items.length, 1);
      assert.equal(repeated.total, '60.00');

      // Alterações de preço não modificam lançamentos antigos.

      settings = await sale.updateDayUseSettings(db, actor, {
        price: '25.00',
        expectedVersion: settings.version,
      });

      assert.equal(
        (await sale.getOrder(db, actor, direct.id))
          .items[0].unitPrice,
        '20.00'
      );

      await assert.rejects(
        sale.updateItem(db, actor, direct.id, direct.items[0].id, {
          quantity: '1.500',
          expectedVersion: direct.version,
        }),
        /quantidade inteira/
      );

      // Transferência preserva preço, período e tipo.

      direct = await sale.transferItem(db, actor, direct.id, {
        itemId: direct.items[0].id,
        destinationOrderId: tab.id,
        quantity: '1',
        expectedVersion: direct.version,
        expectedDestinationVersion: tab.version,
        operationKey: randomUUID(),
      });

      tab = await sale.getOrder(db, actor, tab.id);

      assert.equal(direct.total, '40.00');
      assert.equal(tab.total, '20.00');
      assert.equal(tab.items[0].itemKind, 'DAY_USE');
      assert.equal(tab.items[0].dayUseStartMinute, 480);
      assert.equal(tab.items[0].dayUseEndMinute, 720);
      assert.equal(tab.items[0].unitPrice, '20.00');

      const category = await stock.createCategory(db, actor, {
        name: 'Bebidas',
      });

      const product = await stock.createProduct(db, actor, {
        name: 'Água',
        categoryId: category.id,
        unit: 'UN',
        salePrice: '5.00',
        minimumStock: '1',
        initialStock: '10',
        operationKey: randomUUID(),
      });

      tab = await sale.addItem(db, actor, tab.id, {
        productId: product.id,
        quantity: '1',
        expectedVersion: tab.version,
        operationKey: randomUUID(),
      });

      const customer = await tx.client.create({
        data: {
          arenaId: actor.arenaId,
          name: 'Cliente teste',
          creditLimit: '20.00',
        },
      });

      const register = await createCashRegister(db, actor, {
        name: 'Caixa Day Use',
      });

      const session = await openCashSession(db, actor, {
        cashRegisterId: register.id,
        openingAmount: '0.00',
        openingKey: randomUUID(),
      });

      // Day Use puro: pagamento e fiado sem baixa de estoque.

      const directClose = {
        expectedVersion: direct.version,
        operationKey: randomUUID(),
        shares: [
          {
            name: 'Avulso',
            amount: '20.00',
            payments: [
              { method: 'PIX', amount: '20.00' },
            ],
          },
          {
            clientId: customer.id,
            amount: '20.00',
            payments: [],
            fiado: true,
          },
        ],
      };

      direct = await sale.closeOrder(
        db, actor, direct.id, directClose
      );

      assert.equal(direct.status, 'CLOSED');
      assert.equal(direct.movements.length, 0);

      for (const share of direct.shares) {
        const charge = await getCharge(
          db, actor, share.chargeId
        );

        assert.equal(charge.category, 'DAY_USE');
      }

      assert.equal(
        (await sale.closeOrder(db, actor, direct.id, directClose)).id,
        direct.id
      );

      assert.equal(
        (await stock.getProduct(db, actor, product.id)).stockQuantity,
        '10.000'
      );

      // Comanda mista: baixa somente do produto.

      tab = await sale.closeOrder(db, actor, tab.id, {
        expectedVersion: tab.version,
        operationKey: randomUUID(),
        shares: [{
          amount: '25.00',
          payments: [{ method: 'PIX', amount: '25.00' }],
        }],
      });

      assert.equal(tab.movements.length, 1);

      assert.equal(
        (await stock.getProduct(db, actor, product.id)).stockQuantity,
        '9.000'
      );

      assert.equal(
        (await getCharge(db, actor, tab.shares[0].chargeId)).category,
        'CONSUMPTION'
      );

      // Reabrir preserva as condições originais.

      const preview = await sale.getCorrectionPreview(
        db, actor, direct.id
      );

      const reopened = await sale.correctOrder(
        db, actor, direct.id, {
          kind: 'REOPEN',
          reason: 'Teste Day Use',
          expectedVersion: direct.version,
          expectedRefundHash: preview.refundHash,
          operationKey: randomUUID(),
          keepTable: false,
          sessionId: session.id,
        }
      );

      assert.equal(reopened.total, '40.00');
      assert.equal(reopened.items[0].itemKind, 'DAY_USE');
      assert.equal(reopened.items[0].unitPrice, '20.00');
      assert.equal(reopened.items[0].dayUseStartMinute, 480);
      assert.equal(reopened.items[0].dayUseEndMinute, 720);

      // Day Use não cria reservas automaticamente.

      assert.equal(await tx.courtReservation.count({
        where: { arenaId: actor.arenaId },
      }), 0);

      await tx.$executeRawUnsafe(
        'SET CONSTRAINTS ALL IMMEDIATE'
      );

      throw rollback;

    }, {
      isolationLevel: 'ReadCommitted',
      timeout: 60000,
    }), error => error === rollback);

  } finally {
    await database.$disconnect();
  }
});
