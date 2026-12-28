import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';
import { createCashRegister, openCashSession } from '../src/services/caixaService.js';
import { createManualCharge, cancelManualCharge } from '../src/services/cobrancaService.js';
import { receivePayment } from '../src/services/pagamentoService.js';
import { reversePayment } from '../src/services/estornoService.js';
import { createExpenseCategory, createPayable } from '../src/services/contaPagarService.js';
import { payExpense } from '../src/services/pagamentoDespesaService.js';
import { reverseExpensePayment } from '../src/services/estornoDespesaService.js';
import { getFinancialReport } from '../src/services/relatorioFinanceiroService.js';
import { getDashboard } from '../src/services/dashboardService.js';
import { todayBrazil } from '../src/utils/mensalidade.js';

import * as sales from '../src/services/comandaService.js';
import * as stock from '../src/services/produtoService.js';

const rollback = new Error('Rollback sintético de relatórios');

test('relatórios: vendas, recebimentos, despesas, estornos, período e permissões', async () => {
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
          name: 'Teste relatórios',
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
          name: `Arena relatórios ${n}`,
          slug: `reports-${n}-${suffix}`,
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

      const yesterday = new Date(
        date.getTime() - 86400000
      ).toISOString().slice(0, 10);

      const period = {
        from: yesterday,
        to: today,
      };

      async function makeClient(owner, name) {
        return tx.client.create({
          data: {
            arenaId: owner.arenaId,
            name,
            creditLimit: '1000.00',
          },
        });
      }

      const client = await makeClient(actor, 'Cliente principal');
      const external = await makeClient(other, 'Cliente externo');

      async function makeCharge(owner, customer, amount) {
        return createManualCharge(db, owner, {
          clientId: customer.id,
          description: 'Cobrança sintética',
          amount,
          competenceDate: '2000-01-01',
          dueDate: '2000-01-10',
          operationKey: randomUUID(),
        });
      }

      async function openCash(owner) {
        const register = await createCashRegister(db, owner, {
          name: 'Caixa de teste',
        });

        return openCashSession(db, owner, {
          cashRegisterId: register.id,
          openingAmount: '0.00',
          openingKey: randomUUID(),
        });
      }

      const session = await openCash(actor);
      const otherSession = await openCash(other);

      // Cobranças de R$ 150,00 e outra cancelada.

      const first = await makeCharge(actor, client, '100.00');
      const second = await makeCharge(actor, client, '50.00');
      const canceled = await makeCharge(actor, client, '30.00');

      await cancelManualCharge(db, actor, canceled.id, {
        cancelKey: randomUUID(),
        cancelReason: 'Teste de cancelamento',
      });

      // Um pagamento dividido entre duas cobranças.
      // Não pode ser contabilizado duas vezes.

      const payment = await receivePayment(db, actor, {
        sessionId: session.id,
        method: 'PIX',
        amount: '80.00',
        tenderedAmount: '80.00',
        changeAmount: '0.00',
        operationKey: randomUUID(),
        allocations: [
          { chargeId: first.id, amount: '60.00' },
          { chargeId: second.id, amount: '20.00' },
        ],
      });

      await reversePayment(db, actor, payment.id, {
        sessionId: session.id,
        reason: 'Correção sintética',
        operationKey: randomUUID(),
        allocations: [
          { chargeId: first.id, amount: '10.00' },
        ],
      });

      // Outra arena não pode interferir nos valores.

      const otherCharge = await makeCharge(
        other, external, '500.00'
      );

      await receivePayment(db, other, {
        sessionId: otherSession.id,
        method: 'PIX',
        amount: '30.00',
        tenderedAmount: '30.00',
        changeAmount: '0.00',
        operationKey: randomUUID(),
        allocations: [
          { chargeId: otherCharge.id, amount: '30.00' },
        ],
      });

      // Venda de R$ 50,00 integralmente fiada.

      const productCategory = await stock.createCategory(
        db, actor, { name: 'Bebidas' }
      );

      const product = await stock.createProduct(db, actor, {
        name: 'Produto sintético',
        categoryId: productCategory.id,
        unit: 'UN',
        salePrice: '25.00',
        minimumStock: '1',
        initialStock: '10',
        operationKey: randomUUID(),
      });

      let order = await sales.openOrder(db, actor, {
        kind: 'DIRECT',
        operationKey: randomUUID(),
      });

      order = await sales.addItem(db, actor, order.id, {
        productId: product.id,
        quantity: '2',
        expectedVersion: order.version,
        operationKey: randomUUID(),
      });

      order = await sales.closeOrder(db, actor, order.id, {
        expectedVersion: order.version,
        operationKey: randomUUID(),
        shares: [{
          clientId: client.id,
          amount: '50.00',
          payments: [],
          fiado: true,
        }],
      });

      assert.equal(order.status, 'CLOSED');
      assert.equal(order.total, '50.00');

      // Duas categorias de despesas.

      const energy = await createExpenseCategory(
        db, actor, { name: 'Energia' }
      );

      const water = await createExpenseCategory(
        db, actor, { name: 'Água' }
      );

      async function makePayable(categoryId, amount) {
        return createPayable(db, actor, {
          categoryId,
          description: 'Despesa sintética',
          amount,
          competenceDate: '2000-01-01',
          dueDate: '2000-01-10',
          operationKey: randomUUID(),
        });
      }

      const bill1 = await makePayable(energy.id, '100.00');
      const bill2 = await makePayable(water.id, '50.00');

      // Pagamento realizado ontem, registrado no sistema hoje.

      const expense = await payExpense(db, actor, {
        source: 'EXTERNAL',
        method: 'PIX',
        paidDate: yesterday,
        operationKey: randomUUID(),
        allocations: [
          { payableId: bill1.id, amount: '60.00' },
          { payableId: bill2.id, amount: '15.00' },
        ],
      });

      // Estorno realizado hoje.

      await reverseExpensePayment(db, actor, expense.id, {
        operationKey: randomUUID(),
        allocations: [
          { payableId: bill1.id, amount: '10.00' },
        ],
      });

      const report = await getFinancialReport(db, actor, period);

      // Faturamento não é recebimento.

      assert.equal(report.sales.totalAmount, '50.00');
      assert.equal(report.sales.closedCount, 1);

      assert.equal(report.receipts.grossAmount, '80.00');
      assert.equal(report.receipts.reversedAmount, '10.00');
      assert.equal(report.receipts.netAmount, '70.00');

      assert.equal(
        report.receipts.byMethod.find(row => row.method === 'PIX').netAmount,
        '70.00'
      );

      // Despesas por categoria, sem duplicação.

      assert.equal(report.expenses.grossAmount, '75.00');
      assert.equal(report.expenses.reversedAmount, '10.00');
      assert.equal(report.expenses.netAmount, '65.00');

      assert.equal(
        report.expenses.byCategory.find(row => row.categoryId === energy.id).netAmount,
        '50.00'
      );

      assert.equal(
        report.expenses.byCategory.find(row => row.categoryId === water.id).netAmount,
        '15.00'
      );

      assert.equal(report.financialResult, '5.00');

      // Posição atual: 150 - 70 + 50 = 130.
      // Despesas: 150 - 65 = 85.

      assert.equal(report.receivables.outstandingAmount, '130.00');
      assert.equal(report.receivables.overdueAmount, '80.00');
      assert.equal(report.payables.outstandingAmount, '85.00');
      assert.equal(report.payables.overdueAmount, '85.00');

      // Período: estorno de hoje não altera o total de ontem.

      const previous = await getFinancialReport(db, actor, {
        from: yesterday,
        to: yesterday,
      });

      assert.equal(previous.receipts.netAmount, '0.00');
      assert.equal(previous.expenses.netAmount, '75.00');
      assert.equal(previous.financialResult, '-75.00');

      const current = await getFinancialReport(db, actor, {
        from: today,
        to: today,
      });

      assert.equal(current.receipts.netAmount, '70.00');
      assert.equal(current.expenses.grossAmount, '0.00');
      assert.equal(current.expenses.reversedAmount, '10.00');
      assert.equal(current.expenses.netAmount, '-10.00');
      assert.equal(current.financialResult, '80.00');

      // O saldo atual não muda ao filtrar um período antigo.

      assert.equal(previous.receivables.outstandingAmount, '130.00');

      assert.equal(report.daily.length, 2);
      assert.equal(report.daily[0].day, yesterday);
      assert.equal(report.daily[0].financialResult, '-75.00');
      assert.equal(report.daily[1].day, today);
      assert.equal(report.daily[1].financialResult, '80.00');

      // Reconciliação com o dashboard existente.

      const dashboard = await getDashboard(db, actor, period);

      assert.equal(report.sales.totalAmount, dashboard.sales.totalAmount);
      assert.equal(report.receipts.netAmount, dashboard.receipts.netAmount);
      assert.equal(report.expenses.netAmount, dashboard.expenses.netAmount);
      assert.equal(report.financialResult, dashboard.financialResult);
      assert.equal(
        report.receivables.outstandingAmount,
        dashboard.receivables.outstandingAmount
      );

      // Isolamento por arena.

      const otherReport = await getFinancialReport(db, other, period);

      assert.equal(otherReport.receipts.netAmount, '30.00');
      assert.equal(otherReport.sales.totalAmount, '0.00');
      assert.equal(otherReport.expenses.netAmount, '0.00');
      assert.equal(otherReport.receivables.outstandingAmount, '470.00');

      await assert.rejects(
        getFinancialReport(db, {
          arenaId: other.arenaId,
          userId: actor.userId,
        }, period),
        /Acesso negado/
      );

      // Permissões: financeiro enxerga apenas a seção autorizada.
      // Garçom não recebe relatórios gerais.

      async function createLimitedUser(kind) {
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
            permission: 'payments.read',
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

      const finance = await createLimitedUser('FINANCE');
      const waiter = await createLimitedUser('WAITER');

      const restricted = await getFinancialReport(db, finance, period);

      assert.equal(restricted.receipts.netAmount, '70.00');
      assert.equal(restricted.sales, undefined);
      assert.equal(restricted.expenses, undefined);
      assert.equal(restricted.receivables, undefined);
      assert.equal(restricted.financialResult, undefined);

      await assert.rejects(
        getFinancialReport(db, waiter, period),
        /Acesso negado/
      );

      // Filtros: período inválido e arena enviada pelo navegador.

      await assert.rejects(
        getFinancialReport(db, actor, {
          from: today,
          to: yesterday,
        }),
        /período válido/
      );

      await assert.rejects(
        getFinancialReport(db, actor, {
          ...period,
          arenaId: other.arenaId,
        }),
        /período válido/
      );

      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');

      throw rollback;

    }, {
      isolationLevel: 'ReadCommitted',
      timeout: 90000,
    }), error => error === rollback);

  } finally {
    await database.$disconnect();
  }
});
