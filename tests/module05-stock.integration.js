import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';
import * as service from '../src/services/produtoService.js';

const rollback = new Error('Rollback sintético de estoque');

test('estoque: cadastro, saldo exato, idempotência, política, autorização e PostgreSQL', async () => {
  assert.equal(process.env.NODE_ENV, 'test');
  const config = loadConfig();
  const database = createDatabase(config.databaseUrl);
  try {
    const [dest] = await database.$queryRaw`SELECT current_database() AS db, current_user AS username, host(inet_server_addr()) AS address`;
    assert.equal(dest.db, 'alla_arena_test');
    assert.equal(dest.username, 'arena_test');
    assert.equal(dest.address, '127.0.0.1');

    await assert.rejects(database.$transaction(async tx => {
      const db = new Proxy(tx, {
        get(target, key) {
          if (key === '$transaction') return fn => fn(tx);
          const value = target[key];
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
      const suffix = randomUUID();
      const platform = await tx.platformUser.create({ data: {
        name: 'Teste estoque', email: suffix + '@example.invalid', passwordHash: 'sintetico',
      } });
      const plan = await createPlan(db, platform.id, {
        name: 'Plano estoque ' + suffix, amount: '100.00', trialDays: 0, toleranceDays: 0, userLimit: 10, courtLimit: 5,
      });
      async function arena(n) {
        const record = await createArena(db, platform.id, {
          name: 'Estoque ' + n, slug: 'stock-' + n + '-' + suffix, ownerName: 'Proprietário',
          ownerEmail: n + '-' + suffix + '@example.invalid', ownerPassword: 'Senha sintética exclusiva de teste',
        });
        await assignSubscription(db, platform.id, record.arena.id, { versionId: plan.versions[0].id, status: 'ACTIVE' });
        return { arenaId: record.arena.id, userId: record.owner.id };
      }
      const actor = await arena('a');
      const other = await arena('b');
      async function rejectSQL(action) {
        await tx.$executeRawUnsafe('SAVEPOINT stock_case');
        let error;
        try { await action(); await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE'); }
        catch (err) { error = err; }
        finally {
          await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT stock_case');
          await tx.$executeRawUnsafe('RELEASE SAVEPOINT stock_case');
        }
        assert.ok(error, 'O banco aceitou uma operação inválida');
      }
      const cat = await service.createCategory(db, actor, { name: 'Bebidas' });
      const foreignCat = await service.createCategory(db, other, { name: 'Bebidas' });
      await assert.rejects(service.createCategory(db, actor, { name: 'bebidas' }), /já cadastrada/);
      const input = { name: 'Água', categoryId: cat.id, unit: 'UN', salePrice: '3.50', minimumStock: '5', initialStock: '10.125', operationKey: randomUUID() };
      await assert.rejects(service.createProduct(db, actor, { ...input, categoryId: foreignCat.id }), /não encontrada/);
      const p = await service.createProduct(db, actor, input);
      assert.equal(p.stockQuantity, '10.125');
      assert.equal(p.salePrice, '3.50');
      assert.equal((await service.createProduct(db, actor, input)).id, p.id);
      await assert.rejects(service.createProduct(db, actor, { ...input, salePrice: '4.00' }), /Chave de operação/);
      await assert.rejects(service.getProduct(db, other, p.id), /não encontrado/);
      assert.equal((await service.listProducts(db, other)).products.length, 0);

      const exit = { kind: 'EXIT', quantity: '11.125', operationKey: randomUUID() };
      const out = await service.recordMovement(db, actor, p.id, exit);
      assert.equal(out.product.stockQuantity, '-1.000');
      assert.equal(out.product.lowStock, true);
      assert.equal(out.product.negativeStock, true);
      assert.equal((await service.listProducts(db, actor, { stock: 'NEGATIVE' })).products.length, 1);
      const replay = await service.recordMovement(db, actor, p.id, exit);
      assert.equal(replay.movement.id, out.movement.id);
      await assert.rejects(service.recordMovement(db, actor, p.id, { ...exit, quantity: '1' }), /Chave de operação/);

      await service.setPolicy(db, actor, { allowNegativeStock: false });
      await assert.rejects(service.recordMovement(db, actor, p.id, { kind: 'EXIT', quantity: '1', operationKey: randomUUID() }), /Estoque insuficiente/);
      await rejectSQL(() => tx.stockMovement.create({ data: {
        arenaId: actor.arenaId, productId: p.id, actorId: actor.userId,
        kind: 'EXIT', quantity: '-1.000', operationKey: randomUUID(), requestHash: 'a'.repeat(64),
      } }));
      const restock = { kind: 'ENTRY', quantity: '4.125', operationKey: randomUUID() };
      assert.equal((await service.recordMovement(db, actor, p.id, restock)).product.stockQuantity, '3.125');
      const countInput = { kind: 'ADJUSTMENT', quantity: '7.001', operationKey: randomUUID() };
      const adjustment = await service.recordMovement(db, actor, p.id, countInput);
      assert.equal(adjustment.movement.quantity, '3.876');
      assert.equal(adjustment.product.stockQuantity, '7.001');
      assert.equal(adjustment.product.lowStock, false);

      const current = await service.getProduct(db, actor, p.id);
      const update = { name: current.name, categoryId: cat.id, unit: current.unit, salePrice: '4.00', minimumStock: '5', active: true, expectedUpdatedAt: current.updatedAt.toISOString() };
      await assert.rejects(service.updateProduct(db, actor, p.id, { ...update, unit: 'KG' }), /Unidade/);
      assert.equal((await service.updateProduct(db, actor, p.id, update)).salePrice, '4.00');
      assert.equal((await service.recordMovement(db, actor, p.id, countInput)).product.stockQuantity, '7.001');
      assert.equal((await service.listMovements(db, actor, { productId: p.id })).movements.length, 4);
      await rejectSQL(() => tx.stockMovement.update({ where: { id: out.movement.id }, data: { quantity: '-500' } }));
      await rejectSQL(() => tx.stockMovement.delete({ where: { id: out.movement.id } }));
      await rejectSQL(() => tx.stockMovement.create({ data: {
        arenaId: actor.arenaId, productId: p.id, actorId: other.userId,
        kind: 'ENTRY', quantity: '1', operationKey: randomUUID(), requestHash: 'b'.repeat(64),
      } }));

      const role = await tx.role.findUniqueOrThrow({ where: { arenaId_kind: { arenaId: actor.arenaId, kind: 'WAITER' } } });
      const waiter = await tx.user.create({ data: {
        arenaId: actor.arenaId, roleId: role.id, name: 'Garçom', email: 'waiter-' + suffix + '@example.invalid', passwordHash: 'sintetico',
      } });
      await tx.rolePermission.createMany({ data: [{ arenaId: actor.arenaId, roleId: role.id, permission: 'products.read' }], skipDuplicates: true });
      const limited = { arenaId: actor.arenaId, userId: waiter.id };
      assert.equal((await service.listProducts(db, limited)).products.length, 1);
      await assert.rejects(service.recordMovement(db, limited, p.id, restock), /Acesso negado/);
      await assert.rejects(service.listMovements(db, limited), /Acesso negado/);

      assert.equal(await tx.cashMovement.count({ where: { arenaId: actor.arenaId } }), 0);
      assert.equal(await tx.payable.count({ where: { arenaId: actor.arenaId } }), 0);
      assert.equal(await tx.auditEvent.count({ where: { arenaId: actor.arenaId, entity: 'StockMovement' } }), 4);
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
      throw rollback;
    }, { isolationLevel: 'ReadCommitted', timeout: 60000 }), error => error === rollback);
  } finally {
    await database.$disconnect();
  }
});
