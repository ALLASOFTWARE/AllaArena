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
import { createManualCharge, getCharge, listCharges, cancelManualCharge, getChargeSummary } from '../src/services/cobrancaService.js';
import { receivePayment, getPayment } from '../src/services/pagamentoService.js';

import { previewClientPayment } from '../src/services/recebimentoClienteService.js';

import { listPayments } from '../src/services/historicoRecebimentosService.js';

const rollback = new Error('rollback sintético');
test('Recebimentos, alocações, isolamento e constraints diferidas', async () => {
  assert.equal(process.env.NODE_ENV, 'test');
  const config = loadConfig();
  const database = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) });
  const suffix = randomUUID();
  try {
    const [destination] = await database.$queryRaw`SELECT current_database() AS db, current_user AS username`;
    assert.equal(destination.db, 'alla_arena_test');
    assert.equal(destination.username, 'arena_test');
    await assert.rejects(database.$transaction(async tx => {
      const db = new Proxy(tx, { get(target, key) { if (key === '$transaction') return fn => fn(tx); const value = target[key]; return typeof value === 'function' ? value.bind(target) : value; } });
      const platform = await tx.platformUser.create({ data: { name: 'Teste', email: `${suffix}@example.invalid`, passwordHash: 'sintetico' } });
      const plan = await createPlan(db, platform.id, { name: `Plano ${suffix}`, amount: '100.00', trialDays: 0, toleranceDays: 0, userLimit: 10, courtLimit: 5 });
      async function arena(letter) {
        const result = await createArena(db, platform.id, { name: `Arena ${letter}`, slug: `payment-${letter}-${suffix}`, ownerName: 'Proprietário', ownerEmail: `${letter}-${suffix}@example.invalid`, ownerPassword: 'Senha sintética exclusiva de teste' });
        await assignSubscription(db, platform.id, result.arena.id, { versionId: plan.versions[0].id, status: 'ACTIVE' });
        return { arenaId: result.arena.id, userId: result.owner.id };
      }
      const actor = await arena('a');
      const other = await arena('b');
      const owner = await tx.user.findUniqueOrThrow({ where: { id: actor.userId } });
      const colleague = await tx.user.create({ data: { arenaId: actor.arenaId, roleId: owner.roleId, name: 'Outro operador', email: `colleague-${suffix}@example.invalid`, passwordHash: 'sintetico' } });
      const colleagueActor = { arenaId: actor.arenaId, userId: colleague.id };
      const debtor = await tx.client.create({ data: { arenaId: actor.arenaId, name: 'Devedor' } });
      const payer = await tx.client.create({ data: { arenaId: actor.arenaId, name: 'Pagador' } });
      const register = await createCashRegister(db, actor, { name: 'Caixa' });
      const session = await openCashSession(db, actor, { cashRegisterId: register.id, openingAmount: '0', openingKey: randomUUID() });
      const makeCharge = (amount, dueDate = '2000-01-10', competenceDate = '2000-01-01') => createManualCharge(db, actor, { clientId: debtor.id, description: 'Teste', amount, competenceDate, dueDate, operationKey: randomUUID() });
      const first = await makeCharge('60');
      const second = await makeCharge('50', '2000-01-10', '2000-01-02');
      const canceled = await makeCharge('20');
      await cancelManualCharge(db, actor, canceled.id, { cancelKey: randomUUID(), cancelReason: 'Teste' });
      const base = { sessionId: session.id, method: 'CASH', amount: '60', tenderedAmount: '100', changeAmount: '40', operationKey: randomUUID(), allocations: [{ chargeId: first.id, amount: '60' }] };
      await assert.rejects(receivePayment(db, actor, { ...base, sessionId: randomUUID() }), /Caixa aberto/);
      await assert.rejects(receivePayment(db, other, base), /Caixa aberto/);
      await assert.rejects(receivePayment(db, colleagueActor, base), /outro operador/);
      const externalClient = await tx.client.create({ data: { arenaId: other.arenaId, name: 'Externo' } });
      const externalCharge = await createManualCharge(db, other, { clientId: externalClient.id, description: 'Externa', amount: '60', competenceDate: '2000-01-01', operationKey: randomUUID() });
      await assert.rejects(receivePayment(db, actor, { ...base, allocations: [{ chargeId: externalCharge.id, amount: '60' }] }), /Cobrança não encontrada/);
      await assert.rejects(receivePayment(db, actor, { ...base, method: 'PIX' }), /Troco/);
      await assert.rejects(receivePayment(db, actor, { ...base, method: 'CREDIT_CARD' }), /Troco/);
      await assert.rejects(receivePayment(db, actor, { ...base, allocations: [{ chargeId: canceled.id, amount: '60' }] }), /cancelada/);
      await assert.rejects(receivePayment(db, actor, { ...base, amount: '61', tenderedAmount: '61', changeAmount: '0', allocations: [{ chargeId: first.id, amount: '61' }] }), /excede/);
      // Valida a distribuição pelas cobranças mais antigas.
      const preview = await previewClientPayment(db, actor, {
        clientId: debtor.id,
        scope: 'NON_MONTHLY',
        amount: '80',
      });

      assert.equal(preview.availableAmount, '110.00');
      assert.equal(preview.remainingAmount, '30.00');

      assert.deepEqual(preview.allocations, [
        { chargeId: first.id, amount: '60.00' },
        { chargeId: second.id, amount: '20.00' },
      ]);

      // Mensalidades não existem nesta fixture.
      await assert.rejects(
        previewClientPayment(db, actor, {
          clientId: debtor.id,
          scope: 'MONTHLY',
          amount: '10',
        }),
        /Valor excede saldo disponível/
      );

      // A prévia não pode acessar cliente de outra arena.
      await assert.rejects(
        previewClientPayment(db, other, {
          clientId: debtor.id,
          scope: 'ALL',
          amount: '10',
        }),
        /Cliente não encontrado/
      );

      // A prévia não cria pagamentos.
      assert.equal(
        await tx.payment.count({
          where: { arenaId: actor.arenaId },
        }),
        0
      );

      // Recusa substituição indevida do cliente.
      await assert.rejects(
        receivePayment(db, actor, {
          ...base,
          payerClientId: payer.id,
        }),
        /Cliente do pagamento não corresponde/
      );

      // Recusa recebimento convencional de clientes diferentes.
      const anotherCharge = await createManualCharge(db, actor, {
        clientId: payer.id,
        description: 'Outra pessoa',
        amount: '30',
        competenceDate: '2000-01-01',
        operationKey: randomUUID(),
      });

      await assert.rejects(
        receivePayment(db, actor, {
          ...base,
          allocations: [
            { chargeId: first.id, amount: '30' },
            { chargeId: anotherCharge.id, amount: '30' },
          ],
        }),
        /mesmo cliente/
      );

      // Confirma a alocação retornada pela prévia.
      const integral = await previewClientPayment(db, actor, {
        clientId: debtor.id,
        scope: 'ALL',
        amount: '60',
      });

      const payment = await receivePayment(db, actor, {
        ...base,
        allocations: integral.allocations,
      });

      assert.equal(payment.payerClientId, debtor.id);
      assert.equal(payment.payerName, null);
      assert.equal(payment.amount, '60.00');
      assert.equal(payment.changeAmount, '40.00');
      assert.equal((await receivePayment(db, actor, base)).id, payment.id);
      await assert.rejects(receivePayment(db, actor, { ...base, note: 'Outra operação' }), /Chave/);
      await assert.rejects(getPayment(db, other, payment.id), /não encontrado/);
      assert.equal(await tx.cashMovement.count({ where: { arenaId: actor.arenaId, type: 'RECEIPT' } }), 1);
      assert.equal(await tx.auditEvent.count({ where: { arenaId: actor.arenaId, entity: 'Payment', entityId: payment.id } }), 1);
      assert.equal((await getCharge(db, actor, first.id)).financialStatus, 'PAID');
      await assert.rejects(cancelManualCharge(db, actor, first.id, { cancelKey: randomUUID(), cancelReason: 'Teste' }), /recebimentos/);
      const third = await makeCharge('30');
      const split = { sessionId: session.id, method: 'PIX', amount: '40', tenderedAmount: '40', changeAmount: '0', operationKey: randomUUID(), allocations: [{ chargeId: second.id, amount: '20' }, { chargeId: third.id, amount: '20' }] };
      await receivePayment(db, actor, split);
      const partial = await getCharge(db, actor, second.id);
      assert.equal(partial.paidAmount, '20.00');
      assert.equal(partial.outstandingAmount, '30.00');
      assert.equal(partial.financialStatus, 'PARTIAL');
      assert.equal(partial.isOverdue, true);

      // Resumo financeiro individual.

      const summary = await getChargeSummary(db, actor, {
        clientId: debtor.id,
      });

      assert.equal(summary.totalCount, 4);
      assert.equal(summary.openCount, 2);
      assert.equal(summary.partialCount, 2);
      assert.equal(summary.overdueCount, 2);
      assert.equal(summary.paidCount, 1);
      assert.equal(summary.canceledCount, 1);

      assert.equal(summary.totalAmount, '140.00');
      assert.equal(summary.paidAmount, '100.00');
      assert.equal(summary.outstandingAmount, '40.00');
      assert.equal(summary.overdueAmount, '40.00');
      assert.equal(summary.nonMonthlyOutstandingAmount, '40.00');
      assert.equal(summary.monthlyOutstandingAmount, '0.00');

      // O resumo não depende da situação ou página selecionada.

      const filteredSummary = await getChargeSummary(db, actor, {
        clientId: debtor.id,
        status: 'PAID',
        page: '2',
      });

      assert.deepEqual(filteredSummary, summary);

      // Isolamento do resumo financeiro.

      await assert.rejects(
        getChargeSummary(db, other, {
          clientId: debtor.id,
        }),
        /Cliente não encontrado/
      );

      // Histórico individual.

      const history = await listPayments(db, actor, {
        clientId: debtor.id,
      });

      assert.equal(history.payments.length, 2);

      assert.deepEqual(
        history.payments.map(item => item.amount).sort(),
        ['40.00', '60.00']
      );

      // A consulta por cobrança retorna somente
      // o valor destinado à cobrança específica.

      const chargeHistory = await listPayments(db, actor, {
        chargeId: second.id,
      });

      assert.equal(chargeHistory.payments.length, 1);
      assert.equal(chargeHistory.payments[0].amount, '20.00');
      assert.equal(chargeHistory.payments[0].allocations.length, 1);

      // Filtro por modalidade de pagamento.

      const pixHistory = await listPayments(db, actor, {
        clientId: debtor.id,
        method: 'PIX',
      });

      assert.equal(pixHistory.payments.length, 1);
      assert.equal(pixHistory.payments[0].amount, '40.00');

      // Busca por cliente.

      const searchedHistory = await listPayments(db, actor, {
        search: 'Devedor',
      });

      assert.equal(searchedHistory.payments.length, 2);

      // Filtro pela data efetiva do recebimento.

      const oldHistory = await listPayments(db, actor, {
        clientId: debtor.id,
        from: '2000-01-01',
        to: '2000-01-31',
      });

      assert.equal(oldHistory.payments.length, 0);

      // Histórico não pode consultar cliente de outra arena.

      await assert.rejects(
        listPayments(db, other, {
          clientId: debtor.id,
        }),
        /Cliente não encontrado/
      );
      assert.equal((await listCharges(db, actor, { status: 'OVERDUE' })).charges.length, 2);
      assert.equal((await listCharges(db, actor, { status: 'PARTIAL' })).charges.length, 2);
      assert.equal((await listCharges(db, actor, { status: 'PAID' })).charges.length, 1);
      await tx.client.update({ where: { id: debtor.id }, data: { active: false } });
      await receivePayment(db, actor, { ...split, operationKey: randomUUID(), amount: '30', tenderedAmount: '30', allocations: [{ chargeId: second.id, amount: '30' }] });
      assert.equal((await getCharge(db, actor, second.id)).financialStatus, 'PAID');
      // Avalia realmente os gatilhos diferidos antes do rollback.
      await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
      await tx.$executeRaw`SET CONSTRAINTS ALL DEFERRED`;
      await tx.$executeRaw`SAVEPOINT missing_payment`;
      await tx.cashMovement.create({ data: { arenaId: actor.arenaId, sessionId: session.id, actorId: actor.userId, type: 'RECEIPT', method: 'PIX', amount: '1', operationKey: randomUUID() } });
      await assert.rejects(tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`);
      await tx.$executeRaw`ROLLBACK TO SAVEPOINT missing_payment`;
      throw rollback;
    }, { timeout: 60000 }), error => error === rollback);
  } finally { await database.$disconnect(); }
});
