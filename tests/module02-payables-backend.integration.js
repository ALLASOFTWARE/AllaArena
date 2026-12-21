import { createDatabase } from '../src/config/database.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';
import {
  createExpenseCategory, updateExpenseCategory, listExpenseCategories,
  createPayable, updatePayable, cancelPayable, getPayable, listPayables, getPayableSummary,
} from '../src/services/contaPagarService.js';

const rollback = new Error('rollback sintético de contas a pagar');

test('contas a pagar: cadastro, filtros, resumo, isolamento, edição e cancelamento', async () => {
  assert.equal(process.env.NODE_ENV, 'test');
  const config = loadConfig();
  const database = createDatabase(config.databaseUrl);
  try {
    const [destination] = await database.$queryRaw`SELECT current_database() AS db, current_user AS username, host(inet_server_addr()) AS address`;
    assert.equal(destination.db, 'alla_arena_test');
    assert.equal(destination.username, 'arena_test');
    assert.equal(destination.address, '127.0.0.1');

    await assert.rejects(database.$transaction(async tx => {
      const db = new Proxy(tx, {
        get(target, key) {
          if (key === '$transaction') return fn => fn(tx);
          const value = target[key];
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });

      async function checkDeferred() {
        await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
        await tx.$executeRawUnsafe('SET CONSTRAINTS ALL DEFERRED');
      }

      const suffix = randomUUID();
      const platform = await tx.platformUser.create({
        data: { name: 'Teste contas a pagar', email: `${suffix}@example.invalid`, passwordHash: 'sintetico' },
      });
      const plan = await createPlan(db, platform.id, {
        name: `Plano payable ${suffix}`, amount: '100.00', trialDays: 0, toleranceDays: 0,
        userLimit: 10, courtLimit: 5,
      });
      async function makeArena(n) {
        const a = await createArena(db, platform.id, {
          name: `Payable ${n}`, slug: `payable-${n}-${suffix}`, ownerName: 'Proprietário',
          ownerEmail: `${n}-${suffix}@example.invalid`, ownerPassword: 'Senha sintética exclusiva de teste',
        });
        await assignSubscription(db, platform.id, a.arena.id, { versionId: plan.versions[0].id, status: 'ACTIVE' });
        return { arenaId: a.arena.id, userId: a.owner.id };
      }
      const actor = await makeArena('a');
      const other = await makeArena('b');
      const category = await createExpenseCategory(db, actor, { name: 'Energia' });
      const externalCategory = await createExpenseCategory(db, other, { name: 'Energia' });
      const inactive = await createExpenseCategory(db, actor, { name: 'Outras' });
      await updateExpenseCategory(db, actor, inactive.id, { active: false });
      await assert.rejects(createExpenseCategory(db, actor, { name: 'energia' }), /já cadastrada/);
      await assert.rejects(updateExpenseCategory(db, actor, externalCategory.id, { name: 'Outra' }), /não encontrada/);
      assert.equal((await listExpenseCategories(db, actor, { status: 'ACTIVE' })).categories.length, 1);

      const input = {
        categoryId: category.id, description: 'Energia antiga', beneficiary: 'Companhia',
        amount: '100.00', competenceDate: '2000-01-01', dueDate: '2000-01-31',
        operationKey: randomUUID(),
      };
      await assert.rejects(createPayable(db, actor, { ...input, categoryId: externalCategory.id }), /não encontrada/);
      await assert.rejects(createPayable(db, actor, { ...input, categoryId: inactive.id }), /inativa/);
      const first = await createPayable(db, actor, input);
      assert.equal(first.financialStatus, 'OVERDUE');
      assert.equal(first.outstandingAmount, '100.00');
      assert.equal(first.isOverdue, true);
      assert.equal((await createPayable(db, actor, input)).id, first.id);
      await assert.rejects(createPayable(db, actor, { ...input, amount: '101.00' }), /Chave de operação/);
      await assert.rejects(getPayable(db, other, first.id), /não encontrada/);
      await assert.rejects(updatePayable(db, other, first.id, {
        expectedUpdatedAt: first.updatedAt.toISOString(), amount: '50.00',
      }), /não encontrada/);
      await assert.rejects(cancelPayable(db, other, first.id, { cancelKey: randomUUID() }), /não encontrada/);

      const version = first.updatedAt.toISOString();
      const updated = await updatePayable(db, actor, first.id, { expectedUpdatedAt: version, amount: '120.10' });
      assert.equal(updated.amount, '120.10');
      assert.notEqual(updated.updatedAt.toISOString(), version);
      await assert.rejects(updatePayable(db, actor, first.id, { expectedUpdatedAt: version, amount: '50.00' }), /Conta alterada/);

      const second = await createPayable(db, actor, {
        ...input, description: 'Energia futura', amount: '30.20', competenceDate: '9999-01-01',
        dueDate: null, operationKey: randomUUID(),
      });
      assert.equal(second.financialStatus, 'PENDING');
      const canceledInput = { ...input, description: 'Cancelada', amount: '10.00', operationKey: randomUUID() };
      const third = await createPayable(db, actor, canceledInput);
      const cancelInput = { cancelKey: randomUUID() };
      const canceled = await cancelPayable(db, actor, third.id, cancelInput);
      assert.equal(canceled.financialStatus, 'CANCELED');
      assert.equal(canceled.outstandingAmount, '0.00');
      assert.equal(canceled.cancelReason, null);
      assert.equal((await cancelPayable(db, actor, third.id, cancelInput)).id, third.id);
      await assert.rejects(cancelPayable(db, actor, second.id, cancelInput), /Chave de operação/);
      await assert.rejects(updatePayable(db, actor, third.id, { expectedUpdatedAt: canceled.updatedAt.toISOString(), amount: '5.00' }), /já cancelada/);
      const external = await createPayable(db, other, {
        ...input, categoryId: externalCategory.id, operationKey: randomUUID(),
      });
      assert.ok(external.id);

      // Somente fixture: representa um pagamento já existente no histórico.
      // Não há API de pagamento de despesa nesta etapa.
      const payment = await tx.payablePayment.create({ data: {
        arenaId: actor.arenaId, actorId: actor.userId, method: 'PIX', source: 'EXTERNAL',
        amount: '20.10', operationKey: randomUUID(),
      } });
      await tx.payablePaymentAllocation.create({ data: {
        arenaId: actor.arenaId, paymentId: payment.id, payableId: first.id, amount: '20.10',
      } });
      await checkDeferred();

      const partial = await getPayable(db, actor, first.id);
      assert.equal(partial.paidAmount, '20.10');
      assert.equal(partial.outstandingAmount, '100.00');
      assert.equal(partial.financialStatus, 'PARTIAL');
      assert.equal(partial.isOverdue, true);
      await assert.rejects(updatePayable(db, actor, first.id, {
        expectedUpdatedAt: partial.updatedAt.toISOString(), description: 'Não permitido',
      }), /histórico de pagamentos/);
      await assert.rejects(cancelPayable(db, actor, first.id, { cancelKey: randomUUID() }), /histórico de pagamentos/);

      const list = await listPayables(db, actor, { status: 'OPEN' });
      assert.deepEqual(new Set(list.payables.map(p => p.id)), new Set([first.id, second.id]));
      assert.equal(list.page, 1);
      assert.equal(list.hasMore, false);
      assert.deepEqual((await listPayables(db, actor, { status: 'OVERDUE' })).payables.map(p => p.id), [first.id]);
      assert.deepEqual((await listPayables(db, actor, { status: 'PARTIAL' })).payables.map(p => p.id), [first.id]);
      assert.deepEqual((await listPayables(db, actor, { search: 'futura' })).payables.map(p => p.id), [second.id]);
      assert.equal((await listPayables(db, actor, { from: '2000-01-01', to: '2000-01-01' })).payables.length, 2);
      assert.equal((await listPayables(db, actor, { categoryId: externalCategory.id })).payables.length, 0);

      const summary = await getPayableSummary(db, actor, { status: 'PAID' });
      assert.deepEqual(summary, {
        totalCount: 3, openCount: 2, overdueCount: 1, paidCount: 0, canceledCount: 1,
        totalOriginalAmount: '150.30', totalPaidAmount: '20.10',
        totalOutstandingAmount: '130.20', overdueOutstandingAmount: '100.00',
      });
      const empty = await getPayableSummary(db, actor, { search: 'Não existe' });
      assert.equal(empty.totalOutstandingAmount, '0.00');
      assert.equal(empty.totalCount, 0);

      const waiterRole = await tx.role.findFirstOrThrow({ where: { arenaId: actor.arenaId, kind: 'WAITER' } });
      const waiter = await tx.user.create({ data: {
        arenaId: actor.arenaId, roleId: waiterRole.id, name: 'Garçom teste',
        email: `${suffix}-waiter@example.invalid`, passwordHash: 'sintetico',
      } });
      const unauthorized = { arenaId: actor.arenaId, userId: waiter.id };
      await assert.rejects(listPayables(db, unauthorized), /Acesso negado/);
      await assert.rejects(createPayable(db, unauthorized, { ...input, operationKey: randomUUID() }), /Acesso negado/);
      await assert.rejects(createExpenseCategory(db, unauthorized, { name: 'Proibida' }), /Acesso negado/);

      const audits = await tx.auditEvent.findMany({
        where: { arenaId: actor.arenaId, entity: 'Payable', entityId: third.id },
      });
      assert.equal(audits.length, 2);
      assert.ok(audits.some(row => row.action === 'CANCEL'));
      assert.equal(await tx.cashMovement.count({ where: { arenaId: actor.arenaId } }), 0);
      await checkDeferred();
      throw rollback;
    }, { timeout: 60000, isolationLevel: 'ReadCommitted' }), error => error === rollback);
  } finally {
    await database.$disconnect();
  }
});
