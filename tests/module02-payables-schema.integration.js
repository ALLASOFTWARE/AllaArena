import { createDatabase } from '../src/config/database.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';
import { createCashRegister, openCashSession } from '../src/services/caixaService.js';

const rollback = new Error('rollback sintético de contas a pagar');
const day = s => new Date(s + 'T00:00:00.000Z');

test('contas a pagar: origem, competência, vínculos, alocações e limites no PostgreSQL', async () => {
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
      const externalCategory = await tx.expenseCategory.create({ data: { arenaId: other.arenaId, name: 'Energia' } });
      const createPayable = data => tx.payable.create({ data: {
        arenaId: actor.arenaId, categoryId: category.id, createdById: actor.userId,
        description: 'Conta sintética', amount: '100.00', competenceDate: day('2026-02-01'),
        operationKey: randomUUID(), ...data,
      }});
      const manual = await createPayable({});
      await rejectSQL(() => createPayable({ categoryId: externalCategory.id }), /P2003|23503|foreign key|Payable_category_fkey/i);
      await rejectSQL(() => createPayable({ amount: '0.00' }), /23514|Payable_fields_check|check constraint/i);

      const fixed = await tx.expenseRule.create({ data: {
        arenaId: actor.arenaId, categoryId: category.id, createdById: actor.userId,
        description: 'Conta fixa', mode: 'FIXED', frequency: 'MONTHLY', fixedAmount: '80.00',
        firstDueDate: day('2026-01-31'), anchorDay: 31, operationKey: randomUUID(),
      }});
      const fixedEntry = {
        arenaId: actor.arenaId, ruleId: fixed.id, categoryId: category.id,
        description: fixed.description, mode: 'FIXED', expectedAmount: '80.00',
        competenceDate: day('2026-02-01'), scheduledDue: day('2026-02-28'),
      };
      const occurrence = await tx.expenseOccurrence.create({ data: fixedEntry });
      const automatic = await createPayable({
        occurrenceId: occurrence.id, createdById: null, description: fixed.description,
        amount: '80.00', dueDate: fixedEntry.scheduledDue,
      });
      await checkDeferred();
      await rejectSQL(() => tx.expenseOccurrence.create({ data: fixedEntry }), /P2002|23505|ExpenseOccurrence_rule_period_key/i);
      await rejectSQL(() => tx.expenseOccurrence.create({ data: {
        ...fixedEntry, competenceDate: day('2026-03-01'), scheduledDue: day('2026-03-28'),
      }}), /Vencimento fora do calendário ancorado/i);
      await rejectSQL(() => tx.expenseOccurrence.create({ data: {
        ...fixedEntry, competenceDate: day('2026-03-01'), scheduledDue: day('2026-03-31'),
      }}), /Ocorrência fixa precisa da conta a pagar/i);

      const variable = await tx.expenseRule.create({ data: {
        arenaId: actor.arenaId, categoryId: category.id, createdById: actor.userId,
        description: 'Conta variável', mode: 'VARIABLE', frequency: 'MONTHLY',
        firstDueDate: day('2026-02-10'), anchorDay: 10, operationKey: randomUUID(),
      }});
      const reminder = await tx.expenseOccurrence.create({ data: {
        arenaId: actor.arenaId, ruleId: variable.id, categoryId: category.id,
        description: variable.description, mode: 'VARIABLE',
        competenceDate: day('2026-02-01'), scheduledDue: day('2026-02-10'),
      }});
      await checkDeferred();
      assert.equal(await tx.payable.count({ where: { arenaId: actor.arenaId, occurrenceId: reminder.id } }), 0);
      const informed = await createPayable({
        occurrenceId: reminder.id, amount: '35.50', description: variable.description,
      });
      assert.ok(informed.id);
      await rejectSQL(() => createPayable({ occurrenceId: reminder.id }), /P2002|23505|occurrenceId/i);

      // Mesmo quando a série começa em mês curto, preserva o dia desejado.
      const shortStart = await tx.expenseRule.create({ data: {
        arenaId: actor.arenaId, categoryId: category.id, createdById: actor.userId,
        description: 'Início em fevereiro', mode: 'VARIABLE', frequency: 'MONTHLY',
        firstDueDate: day('2026-02-28'), anchorDay: 31, operationKey: randomUUID(),
      }});
      await tx.expenseOccurrence.create({ data: {
        arenaId: actor.arenaId, ruleId: shortStart.id, categoryId: category.id,
        description: shortStart.description, mode: 'VARIABLE',
        competenceDate: day('2026-03-01'), scheduledDue: day('2026-03-31'),
      }});

      // Datas anuais (29/02) e semanais mantêm a âncora original.
      const annual = await tx.expenseRule.create({ data: {
        arenaId: actor.arenaId, categoryId: category.id, createdById: actor.userId,
        description: 'Conta anual variável', mode: 'VARIABLE', frequency: 'YEARLY',
        firstDueDate: day('2024-02-29'), anchorDay: 29, operationKey: randomUUID(),
      }});
      const annualEntry = {
        arenaId: actor.arenaId, ruleId: annual.id, categoryId: category.id,
        description: annual.description, mode: 'VARIABLE',
        competenceDate: day('2025-01-01'), scheduledDue: day('2025-02-28'),
      };
      await tx.expenseOccurrence.create({ data: annualEntry });
      await tx.expenseOccurrence.create({ data: {
        ...annualEntry, competenceDate: day('2028-01-01'), scheduledDue: day('2028-02-29'),
      }});
      await rejectSQL(() => tx.expenseOccurrence.create({ data: {
        ...annualEntry, competenceDate: day('2026-01-01'), scheduledDue: day('2026-03-28'),
      }}), /Vencimento fora do calendário ancorado/i);

      const weekly = await tx.expenseRule.create({ data: {
        arenaId: actor.arenaId, categoryId: category.id, createdById: actor.userId,
        description: 'Conta semanal variável', mode: 'VARIABLE', frequency: 'WEEKLY',
        firstDueDate: day('2026-02-04'), operationKey: randomUUID(),
      }});
      const weeklyEntry = {
        arenaId: actor.arenaId, ruleId: weekly.id, categoryId: category.id,
        description: weekly.description, mode: 'VARIABLE',
        competenceDate: day('2026-02-09'), scheduledDue: day('2026-02-11'),
      };
      await tx.expenseOccurrence.create({ data: weeklyEntry });
      await rejectSQL(() => tx.expenseOccurrence.create({ data: {
        ...weeklyEntry, competenceDate: day('2026-02-16'), scheduledDue: day('2026-02-19'),
      }}), /Dia semanal inválido/i);

      const movementCount = await tx.cashMovement.count({ where: { arenaId: actor.arenaId } });
      const externalInput = {
        arenaId: actor.arenaId, actorId: actor.userId, source: 'EXTERNAL',
        method: 'PIX', amount: '30.00', operationKey: randomUUID(),
      };
      const external = await tx.payablePayment.create({ data: externalInput });
      await tx.payablePaymentAllocation.createMany({ data: [
        { arenaId: actor.arenaId, paymentId: external.id, payableId: manual.id, amount: '20.00' },
        { arenaId: actor.arenaId, paymentId: external.id, payableId: automatic.id, amount: '10.00' },
      ]});
      await checkDeferred();
      assert.equal(external.cashMovementId, null);
      assert.equal(await tx.cashMovement.count({ where: { arenaId: actor.arenaId } }), movementCount);

      await rejectSQL(async () => {
        await tx.payablePayment.create({ data: { ...externalInput, operationKey: randomUUID() } });
      }, /Total alocado deve corresponder/i);
      await rejectSQL(async () => {
        const p = await tx.payablePayment.create({ data: { ...externalInput, amount: '80.01', operationKey: randomUUID() } });
        await tx.payablePaymentAllocation.create({ data: { arenaId: actor.arenaId, paymentId: p.id, payableId: manual.id, amount: '80.01' } });
      }, /Pagamento de despesa excede saldo/i);
      await rejectSQL(() => tx.payable.update({
        where: { id: manual.id }, data: { amount: '19.00' },
      }), /histórico de pagamento/i);

      const register = await createCashRegister(db, actor, { name: 'Caixa despesas' });
      const session = await openCashSession(db, actor, {
        cashRegisterId: register.id, openingAmount: '50.00', openingKey: randomUUID(),
      });
      const movement = await tx.cashMovement.create({ data: {
        arenaId: actor.arenaId, sessionId: session.id, actorId: actor.userId,
        type: 'PAYMENT', method: 'CASH', amount: '15.00', operationKey: randomUUID(),
        description: 'Despesa sintética',
      }});
      const cashInput = {
        arenaId: actor.arenaId, actorId: actor.userId, source: 'CASH_SESSION',
        sessionId: session.id, cashMovementId: movement.id, movementType: 'PAYMENT',
        method: 'CASH', amount: '15.00', paidAt: movement.createdAt, operationKey: randomUUID(),
      };
      const cash = await tx.payablePayment.create({ data: cashInput });
      await tx.payablePaymentAllocation.create({ data: {
        arenaId: actor.arenaId, paymentId: cash.id, payableId: manual.id, amount: '15.00',
      }});
      await checkDeferred();
      assert.equal(await tx.cashMovement.count({ where: { arenaId: actor.arenaId } }), movementCount + 1);
      await rejectSQL(() => tx.payablePayment.create({ data: {
        ...cashInput, source: 'EXTERNAL', operationKey: randomUUID(),
      }}), /PayablePayment_fields_check|23514|check constraint/i);
      await rejectSQL(() => tx.cashMovement.update({
        where: { id: movement.id }, data: { description: 'Alteração indevida' },
      }), /imutável|histórico|Histórico/i);

      // O pagamento externo e o de caixa compõem o mesmo saldo sem dupla saída.
      const sum = await tx.payablePaymentAllocation.aggregate({
        where: { arenaId: actor.arenaId, payableId: manual.id }, _sum: { amount: true },
      });
      assert.equal(sum._sum.amount.toFixed(2), '35.00');
      await checkDeferred();
      throw rollback;
    }, { timeout: 60000, isolationLevel: 'ReadCommitted' }), error => error === rollback);
  } finally {
    await database.$disconnect();
  }
});
