import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';
import { createCashRegister, openCashSession, closeCashSession } from '../src/services/caixaService.js';
import { createManualCharge, getCharge, getChargeSummary, listCharges } from '../src/services/cobrancaService.js';
import { receivePayment, getPayment } from '../src/services/pagamentoService.js';
import { listPayments } from '../src/services/historicoRecebimentosService.js';
import { previewClientPayment } from '../src/services/recebimentoClienteService.js';
import { reversePayment } from '../src/services/estornoService.js';

const rollback = new Error('rollback sintético de estornos');

test('Estornos: líquido, alocações, replay, caixa fechado, fiado e novo recebimento', async () => {
  assert.equal(process.env.NODE_ENV, 'test');
  const config = loadConfig();
  const database = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) });
  try {
    const [destination] = await database.$queryRaw`
      SELECT current_database() AS db, current_user AS username,
             host(inet_server_addr()) AS address
    `;
    assert.equal(destination.db, 'alla_arena_test');
    assert.equal(destination.username, 'arena_test');
    assert.equal(destination.address, '127.0.0.1');

    await assert.rejects(database.$transaction(async tx => {
      // Todos os dados sintéticos são revertidos. Este teste não comprova
      // concorrência entre conexões independentes.
      const db = new Proxy(tx, {
        get(target, key) {
          if (key === '$transaction') return fn => fn(tx);
          const value = target[key];
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });

      const suffix = randomUUID();
      const platform = await tx.platformUser.create({
        data: { name: 'Teste estorno', email: `${suffix}@example.invalid`, passwordHash: 'sintetico' },
      });
      const plan = await createPlan(db, platform.id, {
        name: `Plano estorno ${suffix}`, amount: '100.00', trialDays: 0, toleranceDays: 0,
        userLimit: 10, courtLimit: 5,
      });
      const makeArena = async n => {
        const arena = await createArena(db, platform.id, {
          name: `Arena estorno ${n}`, slug: `estorno-${n}-${suffix}`, ownerName: 'Proprietário',
          ownerEmail: `${n}-${suffix}@example.invalid`, ownerPassword: 'Senha sintética exclusiva de teste',
        });
        await assignSubscription(db, platform.id, arena.arena.id, {
          versionId: plan.versions[0].id, status: 'ACTIVE',
        });
        return { arenaId: arena.arena.id, userId: arena.owner.id };
      };
      const actor = await makeArena('a');
      const external = await makeArena('b');
      const debtor = await tx.client.create({
        data: { arenaId: actor.arenaId, name: 'Cliente sintético', creditLimit: '100.00' },
      });

      const input = amount => ({
        clientId: debtor.id, description: 'Consumo sintético', amount,
        competenceDate: '2000-01-01', operationKey: randomUUID(),
      });
      const first = await createManualCharge(db, actor, input('80.00'));
      const second = await createManualCharge(db, actor, input('20.00'));
      const register = await createCashRegister(db, actor, { name: 'Caixa estornos' });
      const open = () => openCashSession(db, actor, {
        cashRegisterId: register.id, openingAmount: '0.00', openingKey: randomUUID(),
      });
      const source = await open();
      const pay = (session, method, amount, allocations) => receivePayment(db, actor, {
        sessionId: session.id, payerClientId: debtor.id, method, amount,
        tenderedAmount: amount, changeAmount: '0.00', operationKey: randomUUID(), allocations,
      });
      const original = await pay(source, 'PIX', '70.00', [
        { chargeId: first.id, amount: '60.00' }, { chargeId: second.id, amount: '10.00' },
      ]);
      const cashOriginal = await pay(source, 'CASH', '10.00', [{ chargeId: first.id, amount: '10.00' }]);

      const closed = await closeCashSession(db, actor, source.id, {
        closingKey: randomUUID(),
        counts: [
          { method: 'CASH', countedAmount: '10.00' },
          { method: 'PIX', countedAmount: '70.00' },
          { method: 'DEBIT_CARD', countedAmount: '0.00' },
          { method: 'CREDIT_CARD', countedAmount: '0.00' },
        ],
      });
      assert.ok(closed.session.closedAt);
      const current = await open();
      const reversalInput = {
        sessionId: current.id, reason: 'Correção sintética', operationKey: randomUUID(),
        allocations: [{ chargeId: first.id, amount: '20.00' }, { chargeId: second.id, amount: '5.00' }],
      };
      await assert.rejects(reversePayment(db, external, original.id, reversalInput), /Pagamento não encontrado/);
      await assert.rejects(reversePayment(db, actor, original.id, {
        ...reversalInput, sessionId: source.id,
      }), /Caixa aberto não encontrado/);
      const reversal = await reversePayment(db, actor, original.id, reversalInput);
      assert.equal(reversal.amount, '25.00');
      assert.equal((await reversePayment(db, actor, original.id, reversalInput)).id, reversal.id);
      await assert.rejects(reversePayment(db, actor, original.id, {
        ...reversalInput, reason: 'Alteração indevida',
      }), /Chave de operação já utilizada/);

      const movement = await tx.cashMovement.findUnique({ where: { id: reversal.cashMovementId } });
      assert.equal(movement.type, 'REVERSAL_OUT');
      assert.equal(movement.sessionId, current.id);
      assert.equal(movement.originalMovementId, original.cashMovementId);
      assert.equal((await tx.cashClosingCount.findMany({ where: { sessionId: source.id } })).length, closed.counts.length);
      assert.equal(await tx.cashMovement.count({ where: { sessionId: source.id } }), 2);

      assert.equal((await getCharge(db, actor, first.id)).paidAmount, '50.00');
      assert.equal((await getChargeSummary(db, actor, { clientId: debtor.id })).nonMonthlyOutstandingAmount, '45.00');
      const openCharges = await listCharges(db, actor, { clientId: debtor.id, status: 'OPEN' });
      assert.equal(openCharges.charges.length, 2);
      const preview = await previewClientPayment(db, actor, { clientId: debtor.id, scope: 'ALL', amount: '45.00' });
      assert.equal(preview.availableAmount, '45.00');
      await assert.rejects(createManualCharge(db, actor, input('55.01')), /Limite de fiado excedido/);

      const updated = await getPayment(db, actor, original.id);
      assert.equal(updated.amount, '70.00');
      assert.equal(updated.reversedAmount, '25.00');
      assert.equal(updated.netAmount, '45.00');
      assert.equal(updated.reversalStatus, 'PARTIAL');
      const history = await listPayments(db, actor, { clientId: debtor.id });
      const entry = history.payments.find(row => row.id === original.id);
      assert.equal(entry.netAmount, '45.00');
      assert.equal(entry.reversedAmount, '25.00');

      await assert.rejects(reversePayment(db, actor, original.id, {
        ...reversalInput, operationKey: randomUUID(), allocations: [{ chargeId: first.id, amount: '40.01' }],
      }), /Valor excede saldo disponível para estorno/);
      await assert.rejects(reversePayment(db, actor, cashOriginal.id, {
        ...reversalInput, operationKey: randomUUID(), allocations: [{ chargeId: first.id, amount: '10.00' }],
      }), /Saldo em dinheiro insuficiente para estorno/);

      // Acumulado bruto ultrapassa a cobrança, mas o líquido permanece exato.
      await pay(current, 'PIX', '30.00', [{ chargeId: first.id, amount: '30.00' }]);
      assert.equal((await getCharge(db, actor, first.id)).financialStatus, 'PAID');

      await reversePayment(db, actor, original.id, {
        ...reversalInput, operationKey: randomUUID(), allocations: [
          { chargeId: first.id, amount: '40.00' }, { chargeId: second.id, amount: '5.00' },
        ],
      });
      assert.equal((await getPayment(db, actor, original.id)).reversalStatus, 'FULL');
      assert.equal((await getChargeSummary(db, actor, { clientId: debtor.id })).outstandingAmount, '60.00');
      assert.equal(await tx.paymentReversal.count({ where: { arenaId: actor.arenaId } }), 2);
      assert.equal(await tx.auditEvent.count({
        where: { arenaId: actor.arenaId, entity: 'PaymentReversal', action: 'REVERSE' },
      }), 2);

      // Força validação das constraints diferidas antes do rollback.
      await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
      throw rollback;
    }, { timeout: 60000, isolationLevel: 'ReadCommitted' }), error => error === rollback);
  } finally {
    await database.$disconnect();
  }
});
