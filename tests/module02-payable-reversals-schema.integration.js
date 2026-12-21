import { createDatabase } from '../src/config/database.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';
import { createCashRegister, openCashSession, closeCashSession, getCashSummary } from '../src/services/caixaService.js';

import { getPayable, getPayableSummary, listPayables } from '../src/services/contaPagarService.js';

const rollback = new Error('rollback sintético de estornos de despesas');
const day = s => new Date(s + 'T00:00:00.000Z');

test('estornos de despesas: fonte, alocações, caixa fechado, imutabilidade e saldo líquido', async () => {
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

      // Cada teste negativo usa savepoint próprio, pois uma violação SQL
      // deixa a transação PostgreSQL em erro até o rollback correspondente.
      async function rejectSQL(action, check) {
        await tx.$executeRawUnsafe('SAVEPOINT payable_case');
        let error;
        try {
          await action();
          await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
        } catch (err) {
          error = err;
        } finally {
          await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT payable_case');
          await tx.$executeRawUnsafe('RELEASE SAVEPOINT payable_case');
        }
        assert.ok(error, 'A operação inválida foi aceita');
        const details = [error.code, error.meta?.code, error.message, JSON.stringify(error.meta ?? {})].join(' ');
        assert.match(details, check);
      }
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
      const category = await tx.expenseCategory.create({ data: { arenaId: actor.arenaId, name: 'Energia' } });
      const createPayable = amount => tx.payable.create({ data: {
        arenaId: actor.arenaId, categoryId: category.id, createdById: actor.userId,
        description: 'Despesa sintética', amount, competenceDate: day('2000-01-01'),
        dueDate: day('2000-02-01'), operationKey: randomUUID(),
      } });
      const first = await createPayable('100.00');
      const second = await createPayable('20.00');
      const third = await createPayable('10.00');

      // Fixtures de pagamentos: os futuros serviços ainda não foram habilitados.
      // Os registros externos não geram movimento, inclusive com data anterior.
      async function externalPayment(amount, allocations) {
        const payment = await tx.payablePayment.create({ data: {
          arenaId: actor.arenaId, actorId: actor.userId, source: 'EXTERNAL',
          method: 'PIX', amount, operationKey: randomUUID(), paidAt: day('2000-01-01'),
        } });
        await tx.payablePaymentAllocation.createMany({ data: allocations.map(([payableId, value]) => ({
          arenaId: actor.arenaId, paymentId: payment.id, payableId, amount: value,
        })) });
        return payment;
      }
      const payment = await externalPayment('80.00', [[first.id, '60.00'], [second.id, '20.00']]);
      assert.equal(payment.cashMovementId, null);
      assert.equal(payment.paidAt.toISOString(), day('2000-01-01').toISOString());
      await checkDeferred();

      function externalReversalData(overrides = {}) {
        return {
          arenaId: actor.arenaId, paymentId: payment.id, actorId: actor.userId,
          source: 'EXTERNAL', method: 'PIX', amount: '15.00', operationKey: randomUUID(),
          ...overrides,
        };
      }
      async function reverseWith(data, allocations) {
        const reversal = await tx.payablePaymentReversal.create({ data });
        await tx.payablePaymentReversalAllocation.createMany({ data: allocations.map(([payableId, amount]) => ({
          arenaId: data.arenaId, reversalId: reversal.id, paymentId: data.paymentId, payableId, amount,
        })) });
        return reversal;
      }

      await rejectSQL(() => tx.payablePaymentReversal.create({ data: externalReversalData() }), /Total alocado deve corresponder/i);
      await rejectSQL(() => reverseWith(externalReversalData(), [[first.id, '14.99']]), /Total alocado deve corresponder/i);
      await rejectSQL(() => reverseWith(externalReversalData(), [[third.id, '15.00']]), /P2003|23503|foreign key|original_fkey/i);
      await rejectSQL(() => tx.payablePaymentReversal.create({
        data: externalReversalData({ arenaId: other.arenaId, actorId: other.userId }),
      }), /incompatível|P2003|23503/i);
      await rejectSQL(() => tx.payablePaymentReversal.create({
        data: externalReversalData({ method: 'CASH' }),
      }), /incompatível/i);
      await rejectSQL(() => tx.payablePaymentReversal.create({
        data: externalReversalData({ source: 'CASH_SESSION' }),
      }), /incompatível|check constraint|23514/i);
      await rejectSQL(() => tx.payablePaymentReversal.create({
        data: externalReversalData({ reason: '   ' }),
      }), /check constraint|23514/i);
      await rejectSQL(() => reverseWith(externalReversalData({ amount: '20.01' }),
        [[second.id, '20.01']]), /excede/i);

      const partialInput = externalReversalData();
      const partial = await reverseWith(partialInput, [[first.id, '10.00'], [second.id, '5.00']]);
      await checkDeferred();
      assert.equal(partial.reason, null);
      assert.equal(partial.cashMovementId, null);
      assert.equal(await tx.cashMovement.count({ where: { arenaId: actor.arenaId } }), 0);
      await rejectSQL(() => tx.payablePaymentReversal.create({ data: partialInput }),
        /P2002|23505|operation_key|unique/i);
      await rejectSQL(() => reverseWith(externalReversalData({ amount: '15.01' }),
        [[second.id, '15.01']]), /excede/i);
      await rejectSQL(() => tx.payablePaymentReversal.update({
        where: { id: partial.id }, data: { reason: 'Modificação indevida' },
      }), /histórico/i);
      const allocation = await tx.payablePaymentReversalAllocation.findFirstOrThrow({ where: { reversalId: partial.id } });
      await rejectSQL(() => tx.payablePaymentReversalAllocation.delete({ where: { id: allocation.id } }), /histórico/i);

      // O saldo original de R$ 100,00 volta a ter R$ 50,00 em aberto.
      assert.equal((await getPayable(db, actor, first.id)).paidAmount, '50.00');
      assert.equal((await getPayable(db, actor, first.id)).outstandingAmount, '50.00');
      assert.equal((await getPayable(db, actor, second.id)).outstandingAmount, '5.00');

      // Paga novamente os valores reabertos. A soma bruta histórica do
      // segundo título ultrapassa o original; o líquido permanece exato.
      await externalPayment('5.00', [[second.id, '5.00']]);
      await checkDeferred();
      assert.equal((await getPayable(db, actor, second.id)).financialStatus, 'PAID');
      await rejectSQL(() => externalPayment('0.01', [[second.id, '0.01']]), /excede saldo/i);

      const register = await createCashRegister(db, actor, { name: 'Caixa despesas estorno' });
      const open = openingAmount => openCashSession(db, actor, {
        cashRegisterId: register.id, openingAmount, openingKey: randomUUID(),
      });
      const originalSession = await open('100.00');
      const movement = await tx.cashMovement.create({ data: {
        arenaId: actor.arenaId, sessionId: originalSession.id, actorId: actor.userId,
        type: 'PAYMENT', method: 'CASH', amount: '50.00',
        operationKey: randomUUID(), description: 'Pagamento de despesa sintético',
      } });
      const cashPayment = await tx.payablePayment.create({ data: {
        arenaId: actor.arenaId, actorId: actor.userId, source: 'CASH_SESSION',
        sessionId: originalSession.id, cashMovementId: movement.id, movementType: 'PAYMENT',
        method: 'CASH', amount: '50.00', paidAt: movement.createdAt, operationKey: randomUUID(),
      } });
      await tx.payablePaymentAllocation.create({ data: {
        arenaId: actor.arenaId, paymentId: cashPayment.id, payableId: first.id, amount: '50.00',
      } });
      await checkDeferred();
      assert.equal((await getPayable(db, actor, first.id)).financialStatus, 'PAID');
      const closed = await closeCashSession(db, actor, originalSession.id, {
        closingKey: randomUUID(), counts: [
          { method: 'CASH', countedAmount: '50.00' },
          { method: 'PIX', countedAmount: '0.00' },
          { method: 'DEBIT_CARD', countedAmount: '0.00' },
          { method: 'CREDIT_CARD', countedAmount: '0.00' },
        ],
      });
      assert.ok(closed.session.closedAt);
      const oldCounts = await tx.cashClosingCount.findMany({
        where: { arenaId: actor.arenaId, sessionId: originalSession.id }, orderBy: { method: 'asc' },
      });
      const current = await open('0.00');

      const newMovement = (sessionId, amount, overrides = {}) => tx.cashMovement.create({ data: {
        arenaId: actor.arenaId, sessionId, actorId: actor.userId, type: 'REVERSAL_IN',
        method: 'CASH', amount, operationKey: randomUUID(),
        originalMovementId: movement.id, reason: 'Estorno de pagamento de despesa',
        ...overrides,
      } });
      const cashReversalData = (linked, overrides = {}) => ({
        arenaId: actor.arenaId, paymentId: cashPayment.id, actorId: actor.userId,
        source: 'CASH_SESSION', sessionId: linked.sessionId, cashMovementId: linked.id,
        movementType: 'REVERSAL_IN', method: 'CASH', amount: linked.amount,
        operationKey: randomUUID(), createdAt: linked.createdAt, ...overrides,
      });
      // Não permite crédito avulso vinculado à despesa sem registro de estorno.
      await rejectSQL(() => newMovement(current.id, '1.00'), /sem estorno correspondente/i);
      await rejectSQL(() => newMovement(current.id, '1.00', { type: 'REVERSAL_OUT' }), /sem estorno correspondente/i);
      await rejectSQL(async () => {
        const invalid = await newMovement(originalSession.id, '1.00');
        await reverseWith(cashReversalData(invalid), [[first.id, '1.00']]);
      }, /caixa aberto|caixa fechado|sessão fechada/i);
      await rejectSQL(() => reverseWith(externalReversalData({
        paymentId: cashPayment.id, method: 'CASH', amount: '1.00',
      }), [[first.id, '1.00']]), /incompatível/i);

      await rejectSQL(async () => {
        const invalid = await newMovement(current.id, '1.00', { reason: 'Outra razão' });
        await reverseWith(cashReversalData(invalid), [[first.id, '1.00']]);
      }, /Movimento incompatível/i);

      const incoming = await newMovement(current.id, '20.00');
      const cashReversal = await reverseWith(cashReversalData(incoming), [[first.id, '20.00']]);
      await checkDeferred();
      assert.equal(cashReversal.reason, null);
      assert.equal(cashReversal.source, 'CASH_SESSION');
      const currentSummary = await getCashSummary(db, actor, current.id);
      const cashBalance = currentSummary.balances.find(row => row.method === 'CASH');
      assert.equal(cashBalance.expectedAmount, '20.00');
      assert.equal(cashBalance.inflows, '20.00');
      assert.equal(incoming.originalMovementId, cashPayment.cashMovementId);
      assert.equal(incoming.type, 'REVERSAL_IN');
      assert.equal(await tx.cashMovement.count({ where: { sessionId: originalSession.id } }), 1);
      assert.deepEqual(await tx.cashClosingCount.findMany({
        where: { arenaId: actor.arenaId, sessionId: originalSession.id }, orderBy: { method: 'asc' },
      }), oldCounts);
      assert.equal((await getPayable(db, actor, first.id)).outstandingAmount, '20.00');
      assert.equal((await getPayable(db, actor, first.id)).financialStatus, 'PARTIAL');
      await rejectSQL(() => tx.cashMovement.update({
        where: { id: incoming.id }, data: { description: 'Não permitido' },
      }), /imutável|histórico/i);

      // Conclui o estorno do pagamento externo original (R$ 65 restantes).
      await reverseWith(externalReversalData({ amount: '65.00', reason: 'Correção de lançamento' }),
        [[first.id, '50.00'], [second.id, '15.00']]);
      await checkDeferred();
      const [balance] = await tx.$queryRaw`
        SELECT
          SUM("originalAmount") AS original,
          SUM("reversedAmount") AS reversed,
          SUM("netAmount") AS net
        FROM "PayablePaymentAllocationBalance"
        WHERE "arenaId" = ${actor.arenaId}::uuid AND "paymentId" = ${payment.id}::uuid
      `;
      assert.equal(balance.original.toFixed(2), '80.00');
      assert.equal(balance.reversed.toFixed(2), '80.00');
      assert.equal(balance.net.toFixed(2), '0.00');
      // Primeiro: R$ 30 pagos e R$ 70 abertos. Segundo: R$ 5 pagos e
      // R$ 15 abertos. Terceiro: R$ 10 abertos.
      assert.equal((await getPayable(db, actor, first.id)).outstandingAmount, '70.00');
      const summary = await getPayableSummary(db, actor);
      assert.equal(summary.totalPaidAmount, '35.00');
      assert.equal(summary.totalOutstandingAmount, '95.00');
      assert.equal((await listPayables(db, actor, { status: 'OPEN' })).payables.length, 3);

      // Histórico bruto não é reescrito, mesmo depois do estorno total.
      const historical = await tx.payablePayment.findUniqueOrThrow({ where: { id: payment.id } });
      assert.equal(historical.amount.toFixed(2), '80.00');
      assert.equal(await tx.cashMovement.count({ where: { arenaId: actor.arenaId } }), 2);
      await checkDeferred();
      throw rollback;
    }, { timeout: 60000, isolationLevel: 'ReadCommitted' }), error => error === rollback);
  } finally {
    await database.$disconnect();
  }
});
