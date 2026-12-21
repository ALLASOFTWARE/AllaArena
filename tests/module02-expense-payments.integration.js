import { createDatabase } from '../src/config/database.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';


import { loadConfig } from '../src/config/env.js';

import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';

import {
  createExpenseCategory,
  createPayable,
  getPayable,
  getPayableSummary,
} from '../src/services/contaPagarService.js';

import {
  createCashRegister,
  openCashSession,
  closeCashSession,
  getCashSummary,
} from '../src/services/caixaService.js';

import {
  payExpense,
  getExpensePayment,
  listExpensePayments,
} from '../src/services/pagamentoDespesaService.js';

import {
  reverseExpensePayment,
} from '../src/services/estornoDespesaService.js';

const rollback = new Error('Rollback de teste de despesas');

test('despesas: pagamentos, estornos, caixa, saldo líquido e isolamento', async () => {
  assert.equal(process.env.NODE_ENV, 'test');

  const config = loadConfig();

    const database = createDatabase(config.databaseUrl);

  try {
    const [destination] = await database.$queryRaw`
      SELECT
        current_database() AS db,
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
            if (key === '$transaction') {
              return fn => fn(tx);
            }

            const value = target[key];

            return typeof value === 'function'
              ? value.bind(target)
              : value;
          },
        });

        async function checkDeferred() {
          await tx.$executeRawUnsafe(
            'SET CONSTRAINTS ALL IMMEDIATE'
          );

          await tx.$executeRawUnsafe(
            'SET CONSTRAINTS ALL DEFERRED'
          );
        }

        const suffix = randomUUID();

        const platform = await tx.platformUser.create({
          data: {
            name: 'Teste despesas',
            email: `${suffix}@example.invalid`,
            passwordHash: 'sintetico',
          },
        });

        const plan = await createPlan(db, platform.id, {
          name: `Plano despesas ${suffix}`,
          amount: '100.00',
          trialDays: 0,
          toleranceDays: 0,
          userLimit: 10,
          courtLimit: 5,
        });

        async function makeArena(name) {
          const result = await createArena(db, platform.id, {
            name: `Arena ${name}`,
            slug: `expense-${name}-${suffix}`,
            ownerName: 'Proprietário',
            ownerEmail: `${name}-${suffix}@example.invalid`,
            ownerPassword: 'Senha exclusiva de teste sintético',
          });

          await assignSubscription(
            db,
            platform.id,
            result.arena.id,
            {
              versionId: plan.versions[0].id,
              status: 'ACTIVE',
            }
          );

          return {
            arenaId: result.arena.id,
            userId: result.owner.id,
          };
        }

        const actor = await makeArena('principal');
        const other = await makeArena('externa');

        const category = await createExpenseCategory(
          db,
          actor,
          { name: 'Energia' }
        );

        const create = amount => createPayable(db, actor, {
          categoryId: category.id,
          description: 'Despesa de teste',
          amount,
          competenceDate: '2000-01-01',
          operationKey: randomUUID(),
        });

        const first = await create('100.00');
        const second = await create('30.00');

        // Pagamento externo de várias contas.

        const externalInput = {
          source: 'EXTERNAL',
          method: 'PIX',
          paidDate: '2020-01-01',
          operationKey: randomUUID(),

          allocations: [
            { payableId: first.id, amount: '60.00' },
            { payableId: second.id, amount: '20.00' },
          ],
        };

        const external = await payExpense(
          db,
          actor,
          externalInput
        );

        await checkDeferred();

        assert.equal(external.amount, '80.00');
        assert.equal(external.netAmount, '80.00');
        assert.equal(external.cashMovementId, null);

        const [dateDebug] = await tx.$queryRaw`
            SELECT
                current_setting('TimeZone') AS timezone,

                (
                TIMESTAMP '2020-01-01 00:00:00'
                AT TIME ZONE 'America/Sao_Paulo'
                ) AS "converted",

                to_char(
                p."paidAt" AT TIME ZONE 'UTC',
                'YYYY-MM-DD HH24:MI:SS'
                ) AS "storedUtc",

                to_char(
                p."paidAt" AT TIME ZONE 'America/Sao_Paulo',
                'YYYY-MM-DD HH24:MI:SS'
                ) AS "storedCivil"

            FROM "PayablePayment" p

            WHERE p."id" = ${external.id}::uuid
            `;

            console.log('DIAGNÓSTICO DE DATA:', {
            returned: external.paidAt.toISOString(),
            ...dateDebug,
            });

        assert.equal(
          external.paidAt.toISOString(),
          '2020-01-01T03:00:00.000Z'
        );

        assert.equal(
          (await getPayable(db, actor, first.id)).outstandingAmount,
          '40.00'
        );

        assert.equal(
          (await payExpense(db, actor, externalInput)).id,
          external.id
        );

        assert.equal(
          await tx.cashMovement.count({
            where: { arenaId: actor.arenaId },
          }),
          0
        );

        // Isolamento entre arenas.

        await assert.rejects(
          getExpensePayment(db, other, external.id),
          /não encontrado/
        );

        await assert.rejects(
          payExpense(db, other, {
            ...externalInput,
            operationKey: randomUUID(),
          }),
          /não encontrada/
        );

        await assert.rejects(
          payExpense(db, actor, {
            ...externalInput,
            note: 'Tentativa de alterar operação',
          }),
          /Chave de operação/
        );

        // Pagamento pelo caixa.

        const register = await createCashRegister(
          db,
          actor,
          { name: 'Caixa despesas' }
        );

        const open = amount => openCashSession(db, actor, {
          cashRegisterId: register.id,
          openingAmount: amount,
          openingKey: randomUUID(),
        });

        const source = await open('40.00');

        await assert.rejects(
          payExpense(db, actor, {
            source: 'CASH_SESSION',
            sessionId: source.id,
            method: 'CASH',
            operationKey: randomUUID(),

            allocations: [
              { payableId: first.id, amount: '40.00' },
              { payableId: second.id, amount: '0.01' },
            ],
          }),
          /Saldo em dinheiro insuficiente/
        );

        const cashInput = {
          source: 'CASH_SESSION',
          sessionId: source.id,
          method: 'CASH',
          operationKey: randomUUID(),

          allocations: [
            { payableId: first.id, amount: '40.00' },
          ],
        };

        const cashPayment = await payExpense(
          db,
          actor,
          cashInput
        );

        await checkDeferred();

        assert.equal(
          (await getPayable(db, actor, first.id)).financialStatus,
          'PAID'
        );

        // Fecha caixa original.

        const closing = await closeCashSession(
          db,
          actor,
          source.id,
          {
            closingKey: randomUUID(),

            counts: [
              { method: 'CASH', countedAmount: '0.00' },
              { method: 'PIX', countedAmount: '0.00' },
              { method: 'DEBIT_CARD', countedAmount: '0.00' },
              { method: 'CREDIT_CARD', countedAmount: '0.00' },
            ],
          }
        );

        assert.ok(closing.session.closedAt);

        const current = await open('0.00');

        // Estorno no caixa atual, sem justificativa.

        const reversalInput = {
          sessionId: current.id,
          operationKey: randomUUID(),

          allocations: [
            { payableId: first.id, amount: '15.00' },
          ],
        };

        await assert.rejects(
          reverseExpensePayment(
            db,
            actor,
            cashPayment.id,
            {
              ...reversalInput,
              sessionId: source.id,
            }
          ),
          /Caixa aberto não encontrado/
        );

        const reversal = await reverseExpensePayment(
          db,
          actor,
          cashPayment.id,
          reversalInput
        );

        await checkDeferred();

        assert.equal(reversal.amount, '15.00');
        assert.equal(reversal.reason, null);
        assert.equal(reversal.sessionId, current.id);

        assert.equal(
          (
            await reverseExpensePayment(
              db,
              actor,
              cashPayment.id,
              reversalInput
            )
          ).id,
          reversal.id
        );

        const summary = await getCashSummary(
          db,
          actor,
          current.id
        );

        assert.equal(
          summary.balances.find(
            item => item.method === 'CASH'
          ).expectedAmount,
          '15.00'
        );

        assert.equal(
          await tx.cashMovement.count({
            where: { sessionId: source.id },
          }),
          1
        );

        // Paga novamente a dívida reaberta pelo estorno.

        await payExpense(db, actor, {
          ...externalInput,
          operationKey: randomUUID(),

          allocations: [
            { payableId: first.id, amount: '15.00' },
          ],
        });

        await checkDeferred();

        assert.equal(
          (await getPayable(db, actor, first.id)).financialStatus,
          'PAID'
        );

        // Estorno parcial externo.

        const externalReversalInput = {
          operationKey: randomUUID(),

          allocations: [
            { payableId: first.id, amount: '10.00' },
            { payableId: second.id, amount: '5.00' },
          ],
        };

        await assert.rejects(
          reverseExpensePayment(
            db,
            actor,
            external.id,
            {
              ...externalReversalInput,
              sessionId: current.id,
            }
          ),
          /Estorno externo/
        );

        const externalReversal =
          await reverseExpensePayment(
            db,
            actor,
            external.id,
            externalReversalInput
          );

        await checkDeferred();

        assert.equal(externalReversal.cashMovementId, null);

        await assert.rejects(
          reverseExpensePayment(
            db,
            actor,
            external.id,
            {
              operationKey: randomUUID(),

              allocations: [
                { payableId: second.id, amount: '15.01' },
              ],
            }
          ),
          /Valor excede saldo disponível/
        );

        // Estorna o restante do pagamento externo.

        await reverseExpensePayment(
          db,
          actor,
          external.id,
          {
            operationKey: randomUUID(),

            allocations: [
              { payableId: first.id, amount: '50.00' },
              { payableId: second.id, amount: '15.00' },
            ],
          }
        );

        await checkDeferred();

        const original = await getExpensePayment(
          db,
          actor,
          external.id
        );

        assert.equal(original.amount, '80.00');
        assert.equal(original.reversedAmount, '80.00');
        assert.equal(original.netAmount, '0.00');
        assert.equal(original.reversalStatus, 'FULL');

        // Histórico geral.

        const history = await listExpensePayments(db, actor);

        assert.equal(history.payments.length, 3);
        assert.equal(history.page, 1);
        assert.equal(history.hasMore, false);

        // Filtros por data, modalidade e origem.

        const filtered = await listExpensePayments(db, actor, {
          source: 'EXTERNAL',
          method: 'PIX',
          from: '2020-01-01',
          to: '2020-01-01',
        });

        assert.equal(filtered.payments.length, 2);

        // Histórico individual da despesa.

        const individual = await listExpensePayments(db, actor, {
          payableId: second.id,
        });

        assert.equal(individual.payments.length, 1);

        const entry = individual.payments[0];

        assert.equal(entry.id, external.id);
        assert.equal(entry.amount, '80.00');

        assert.equal(
          entry.selectedAllocation.amount,
          '20.00'
        );

        assert.equal(
          entry.selectedAllocation.reversedAmount,
          '20.00'
        );

        assert.equal(
          entry.selectedAllocation.netAmount,
          '0.00'
        );

        // Isolamento entre arenas.

        const foreignHistory = await listExpensePayments(
          db,
          other
        );

        assert.equal(foreignHistory.payments.length, 0);

        await assert.rejects(
          listExpensePayments(db, other, {
            payableId: second.id,
          }),
          /Conta a pagar não encontrada/
        );

        const totals = await getPayableSummary(
          db,
          actor
        );

        assert.equal(totals.totalPaidAmount, '40.00');
        assert.equal(totals.totalOutstandingAmount, '90.00');

        assert.equal(
          await tx.cashMovement.count({
            where: { arenaId: actor.arenaId },
          }),
          2
        );

        assert.equal(
          await tx.auditEvent.count({
            where: {
              arenaId: actor.arenaId,
              entity: 'PayablePaymentReversal',
              action: 'REVERSE',
            },
          }),
          3
        );

        // Confere autorização de operador sem permissões.

        const role = await tx.role.findFirstOrThrow({
          where: {
            arenaId: actor.arenaId,
            kind: 'WAITER',
          },
        });

        const waiter = await tx.user.create({
          data: {
            arenaId: actor.arenaId,
            roleId: role.id,
            name: 'Garçom de teste',
            email: `waiter-${suffix}@example.invalid`,
            passwordHash: 'sintetico',
          },
        });

        const unauthorized = {
          arenaId: actor.arenaId,
          userId: waiter.id,
        };

        await assert.rejects(
          payExpense(db, unauthorized, externalInput),
          /Acesso negado/
        );

        await assert.rejects(
          reverseExpensePayment(
            db,
            unauthorized,
            external.id,
            externalReversalInput
          ),
          /Acesso negado/
        );

        await checkDeferred();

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