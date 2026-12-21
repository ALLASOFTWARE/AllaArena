import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';

import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';
import { hashPassword } from '../src/utils/security.js';

import {
  generateExpenseRule,
} from '../src/services/geracaoDespesaService.js';

import {
  createExpenseCategory,
  createPayable,
} from '../src/services/contaPagarService.js';

const rollback = new Error('Rollback sintético');
const password = 'Senha sintética exclusiva de teste';

test('HTTP: pagamentos de despesas, permissões, CSRF e isolamento', async () => {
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

        const suffix = randomUUID();

        const platform = await tx.platformUser.create({
          data: {
            name: 'Teste HTTP',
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

        async function makeArena(name) {
          const result = await createArena(db, platform.id, {
            name: `Arena ${name}`,
            slug: `expense-${name}-${suffix}`,
            ownerName: 'Proprietário',
            ownerEmail: `${name}-${suffix}@example.invalid`,
            ownerPassword: password,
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

          return result;
        }

        const first = await makeArena('a');
        const second = await makeArena('b');

        async function makePayable(arena) {
          const actor = {
            arenaId: arena.arena.id,
            userId: arena.owner.id,
          };

          const category = await createExpenseCategory(
            db,
            actor,
            { name: 'Energia' }
          );

          return createPayable(db, actor, {
            categoryId: category.id,
            description: 'Conta de energia',
            amount: '100.00',
            competenceDate: '2020-01-01',
            operationKey: randomUUID(),
          });
        }

        const payable = await makePayable(first);
        const foreign = await makePayable(second);

        // Garçom sem permissões financeiras.

        const waiterRole = await tx.role.findUniqueOrThrow({
          where: {
            arenaId_kind: {
              arenaId: first.arena.id,
              kind: 'WAITER',
            },
          },
        });

        const waiter = await tx.user.create({
          data: {
            arenaId: first.arena.id,
            roleId: waiterRole.id,
            name: 'Garçom',
            email: `waiter-${suffix}@example.invalid`,
            passwordHash: await hashPassword(password),
          },
        });

        // Financeiro autorizado a consultar e pagar,
        // mas não estornar.

        const financeRole = await tx.role.findUniqueOrThrow({
          where: {
            arenaId_kind: {
              arenaId: first.arena.id,
              kind: 'FINANCE',
            },
          },
        });

        await tx.rolePermission.createMany({
          data: ['payables.read', 'payables.pay'].map(permission => ({
            arenaId: first.arena.id,
            roleId: financeRole.id,
            permission,
          })),
          skipDuplicates: true,
        });

        const finance = await tx.user.create({
          data: {
            arenaId: first.arena.id,
            roleId: financeRole.id,
            name: 'Financeiro',
            email: `finance-${suffix}@example.invalid`,
            passwordHash: await hashPassword(password),
          },
        });

        const server = createApp({
          config,
          database: db,
        }).listen(0, '127.0.0.1');

        await once(server, 'listening');

        const base = `http://127.0.0.1:${server.address().port}`;

        async function login(arena, user) {
          const response = await fetch(`${base}/auth/login`, {
            method: 'POST',
            headers: {
              Origin: config.corsOrigin,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              slug: arena.arena.slug,
              email: user.email,
              password,
            }),
          });

          assert.equal(response.status, 200);

          return {
            cookie: response.headers.get('set-cookie'),
            csrf: (await response.json()).csrfToken,
          };
        }

        async function request(
          expected,
          path,
          session,
          body,
          csrf = true,
          method = body === undefined ? 'GET' : 'POST'
        ){
          const headers = {
            Origin: config.corsOrigin,
          };

          if (session) {
            headers.Cookie = session.cookie;
          }

          if (body !== undefined) {
            headers['Content-Type'] = 'application/json';

            if (session && csrf) {
              headers['X-CSRF-Token'] = session.csrf;
            }
          }

          const response = await fetch(`${base}${path}`, {
            method,
            headers,
            ...(body === undefined
              ? {}
              : { body: JSON.stringify(body) }),
          });

          const result = await response.json();

          assert.equal(
            response.status,
            expected,
            `${path}: ${JSON.stringify(result)}`
          );

          return result;
        }

        try {
          const owner = await login(first, first.owner);
          const other = await login(second, second.owner);
          const limited = await login(first, waiter);
          const operator = await login(first, finance);

          const path = '/payables/payments';

          const input = {
            source: 'EXTERNAL',
            method: 'PIX',
            paidDate: '2020-01-01',
            operationKey: randomUUID(),
            allocations: [
              {
                payableId: payable.id,
                amount: '60.00',
              },
            ],
          };

          // Autenticação e permissões.

          await request(401, path);
          await request(403, path, limited);
          await request(403, path, limited, input);

          // Proteção CSRF.

          await request(403, path, owner, input, false);

          await request(
            403,
            path,
            { ...owner, csrf: 'token-invalido' },
            input
          );

          // Impede pagamento de conta de outra arena.

          await request(404, path, owner, {
            ...input,
            allocations: [
              {
                payableId: foreign.id,
                amount: '60.00',
              },
            ],
          });

          // Pagamento válido por operador financeiro.

          const { payment } = await request(
            201,
            path,
            operator,
            input
          );

          assert.equal(payment.amount, '60.00');
          assert.equal(payment.netAmount, '60.00');

          // Reenvio não duplica pagamento.

          const replay = await request(
            201,
            path,
            operator,
            input
          );

          assert.equal(replay.payment.id, payment.id);

          const detailPath = `${path}/${payment.id}`;
          const reversePath = `${detailPath}/reverse`;

          // Histórico e detalhes isolados por arena.

          const history = await request(200, path, owner);

          assert.equal(history.payments.length, 1);

          const foreignHistory = await request(
            200,
            path,
            other
          );

          assert.equal(foreignHistory.payments.length, 0);

          await request(404, detailPath, other);
          await request(403, detailPath, limited);

          await request(
            404,
            `${path}?payableId=${foreign.id}`,
            owner
          );

          // Impede pagamento acima do saldo.

          await request(409, path, owner, {
            ...input,
            operationKey: randomUUID(),
            allocations: [
              {
                payableId: payable.id,
                amount: '40.01',
              },
            ],
          });

          const reversalInput = {
            operationKey: randomUUID(),
            allocations: [
              {
                payableId: payable.id,
                amount: '20.00',
              },
            ],
          };

          // Estorno exige permissão específica e CSRF.

          await request(
            403,
            reversePath,
            operator,
            reversalInput
          );

          await request(
            403,
            reversePath,
            owner,
            reversalInput,
            false
          );

          await request(
            404,
            reversePath,
            other,
            reversalInput
          );

          // Estorno válido sem justificativa.

          const { reversal } = await request(
            201,
            reversePath,
            owner,
            reversalInput
          );

          assert.equal(reversal.amount, '20.00');

          const repeatedReversal = await request(
            201,
            reversePath,
            owner,
            reversalInput
          );

          assert.equal(
            repeatedReversal.reversal.id,
            reversal.id
          );

          const updated = await request(
            200,
            detailPath,
            owner
          );

          assert.equal(updated.payment.amount, '60.00');
          assert.equal(updated.payment.reversedAmount, '20.00');
          assert.equal(updated.payment.netAmount, '40.00');

          const account = await request(
            200,
            `/payables/${payable.id}`,
            owner
          );

          assert.equal(account.payable.paidAmount, '40.00');
          assert.equal(account.payable.outstandingAmount, '60.00');

          // Pagamentos externos não movimentam caixa.

          assert.equal(await tx.cashMovement.count({
            where: { arenaId: first.arena.id },
          }), 0);

          // Rotas de recorrências.

          const rulesPath = '/payables/recurring';

          const recurrenceInput = {
            categoryId: payable.categoryId,
            description: 'Energia recorrente',
            mode: 'VARIABLE',
            frequency: 'MONTHLY',
            fixedAmount: null,
            firstDueDate: '2020-01-31',
            anchorDay: 31,
            endDate: '2020-01-31',
            operationKey: randomUUID(),
          };

          await request(401, rulesPath);

          await request(403, rulesPath, limited);

          await request(
            403,
            rulesPath,
            operator,
            recurrenceInput
          );

          await request(
            403,
            rulesPath,
            owner,
            recurrenceInput,
            false
          );

          await request(400, rulesPath, owner, {
            ...recurrenceInput,
            arenaId: second.arena.id,
          });

          await request(404, rulesPath, owner, {
            ...recurrenceInput,
            categoryId: foreign.categoryId,
          });

          const { rule } = await request(
            201,
            rulesPath,
            owner,
            recurrenceInput
          );

          assert.equal(rule.mode, 'VARIABLE');

          assert.equal(
            (await request(
              201,
              rulesPath,
              owner,
              recurrenceInput
            )).rule.id,
            rule.id
          );

          const rulePath = `${rulesPath}/${rule.id}`;

          await request(404, rulePath, other);

          assert.equal(
            (await request(200, rulePath, operator)).rule.id,
            rule.id
          );

          // Edição protegida por versão.

          const {
            operationKey: recurrenceKey,
            ...ruleFields
          } = recurrenceInput;

          const edited = await request(
            200,
            rulePath,
            owner,
            {
              ...ruleFields,
              description: 'Energia mensal',
              expectedUpdatedAt: rule.updatedAt,
            },
            true,
            'PATCH'
          );

          assert.equal(
            edited.rule.description,
            'Energia mensal'
          );

          // Inativar e reativar.

          const inactive = await request(
            200,
            `${rulePath}/status`,
            owner,
            {
              active: false,
              expectedUpdatedAt: edited.rule.updatedAt,
            },
            true,
            'PATCH'
          );

          assert.equal(inactive.rule.active, false);

          const resumed = await request(
            200,
            `${rulePath}/status`,
            owner,
            {
              active: true,
              expectedUpdatedAt: inactive.rule.updatedAt,
            },
            true,
            'PATCH'
          );

          assert.equal(resumed.rule.active, true);

          // Simula execução interna do job.

          await generateExpenseRule(
            db,
            first.arena.id,
            rule.id
          );

          const occurrencesPath = '/payables/occurrences';

          await request(403, occurrencesPath, limited);

          const pending = await request(
            200,
            `${occurrencesPath}?ruleId=${rule.id}&status=PENDING`,
            owner
          );

          assert.equal(pending.occurrences.length, 1);

          const reminder = pending.occurrences[0];

          const confirmPath =
            `${occurrencesPath}/${reminder.id}/confirm`;

          const confirmation = {
            amount: '185.90',
            operationKey: randomUUID(),
          };

          await request(403, confirmPath, operator, confirmation);

          await request(403, confirmPath, owner, confirmation, false);

          await request(404, confirmPath, other, confirmation);

          const confirmed = await request(
            201,
            confirmPath,
            owner,
            confirmation
          );

          assert.equal(confirmed.occurrence.status, 'GENERATED');

          assert.equal(
            confirmed.occurrence.payable.amount,
            '185.90'
          );

          const replayConfirmation = await request(
            201,
            confirmPath,
            owner,
            confirmation
          );

          assert.equal(
            replayConfirmation.occurrence.payable.id,
            confirmed.occurrence.payable.id
          );

          // Verifica a auditoria realizada pelo sistema.

          const automaticAudit = await request(
            200,
            '/arena-admin/audit?entity=ExpenseOccurrence',
            owner
          );

          assert.ok(
            automaticAudit.events.some(event =>
              event.entityId === reminder.id &&
              event.systemActor === 'EXPENSE_RECURRENCE'
            )
          );

          assert.equal(
            await tx.cashMovement.count({
              where: { arenaId: first.arena.id },
            }),
            0
          );

          // Verifica constraints antes do rollback.

          await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
        } finally {
          await new Promise((resolve, reject) =>
            server.close(error =>
              error ? reject(error) : resolve()
            )
          );
        }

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