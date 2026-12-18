import test from 'node:test';
import assert from 'node:assert/strict';

import { once } from 'node:events';
import { randomUUID } from 'node:crypto';

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

import { loadConfig } from '../src/config/env.js';
import { createApp } from '../src/app.js';

import {
  createArena,
} from '../src/services/plataformaArenaService.js';

import {
  createPlan,
} from '../src/services/planoService.js';

import {
  assignSubscription,
  changeSubscriptionStatus,
} from '../src/services/assinaturaService.js';

import {
  createUser,
} from '../src/services/usuarioService.js';

import {
  createUserSession,
} from '../src/services/sessionService.js';

import {
  ARENA_SESSION_COOKIE,
} from '../src/utils/sessionCookie.js';

import {
  moneyToCents,
} from '../src/validators/caixaValidator.js';

const ROLLBACK = new Error('Rollback sintético');

test('Fluxo integrado de controle de caixas', async () => {
  assert.equal(process.env.NODE_ENV, 'test');

  const config = loadConfig();

  const database = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: config.databaseUrl,
    }),
  });

  const suffix = randomUUID();

  const password = 'Senha sintética exclusiva de teste';

  try {
    // Proteção adicional contra o banco incorreto.

    const [destination] = await database.$queryRaw`
      SELECT current_database() AS db
    `;

    assert.equal(destination.db, 'alla_arena_test');

    await assert.rejects(
      database.$transaction(async tx => {
        const db = {
          $transaction: fn => fn(tx),
          arena: tx.arena,
          user: tx.user,
          userSession: tx.userSession,
          cashRegister: tx.cashRegister,
          cashSession: tx.cashSession,
          cashMovement: tx.cashMovement,
          cashClosingCount: tx.cashClosingCount,
        };

        // Preparação de dados sintéticos.

        const platform = await tx.platformUser.create({
          data: {
            name: 'Plataforma de teste',
            email: `${suffix}@example.invalid`,
            passwordHash: 'sintetico',
          },
        });

        const plan = await createPlan(
          db,
          platform.id,
          {
            name: `Plano ${suffix}`,
            amount: '100.00',
            trialDays: 0,
            toleranceDays: 0,
            userLimit: 10,
            courtLimit: 5,
          }
        );

        async function makeArena(letter) {
          const result = await createArena(
            db,
            platform.id,
            {
              name: `Arena ${letter}`,
              slug: `cash-${letter}-${suffix}`,
              ownerName: 'Proprietário',
              ownerEmail: `${letter}-${suffix}@example.invalid`,
              ownerPassword: password,
            }
          );

          const subscription = await assignSubscription(
            db,
            platform.id,
            result.arena.id,
            {
              versionId: plan.versions[0].id,
              status: 'ACTIVE',
            }
          );

          return {
            ...result,
            subscription,
          };
        }

        const arenaA = await makeArena('a');
        const arenaB = await makeArena('b');

        const ownerActor = {
          arenaId: arenaA.arena.id,
          userId: arenaA.owner.id,
        };

        // Funcionário com acesso limitado ao próprio caixa.

        const role = await tx.role.findUniqueOrThrow({
          where: {
            arenaId_kind: {
              arenaId: arenaA.arena.id,
              kind: 'FINANCE',
            },
          },
        });

        await tx.rolePermission.createMany({
          data: [
            'cash.read',
            'cash.open',
            'cash.close',
            'cash.supply',
            'cash.withdraw',
          ].map(permission => ({
            arenaId: arenaA.arena.id,
            roleId: role.id,
            permission,
          })),
          skipDuplicates: true,
        });

        const employee = await createUser(
          db,
          ownerActor,
          {
            name: 'Operador de teste',
            email: `employee-${suffix}@example.invalid`,
            password,
            roleId: role.id,
          }
        );

        // Sessões autenticadas reais.

        async function authenticate(arena, user) {
          const issued = await createUserSession(db, {
            slug: arena.slug,
            email: user.email,
            password,
          });

          assert.ok(issued);

          return {
            cookie:
              `${ARENA_SESSION_COOKIE}=${issued.token}`,

            csrf: issued.csrf,
          };
        }

        const owner = await authenticate(
          arenaA.arena,
          arenaA.owner
        );

        const outsider = await authenticate(
          arenaB.arena,
          arenaB.owner
        );

        const worker = await authenticate(
          arenaA.arena,
          employee
        );

        // Servidor temporário para testar a API.

        const server = createApp({
          config,
          database: db,
        }).listen(0, '127.0.0.1');

        await once(server, 'listening');

        const base =
          `http://127.0.0.1:${server.address().port}`;

        async function request(
          session,
          method,
          path,
          body,
          expected = 200,
          csrf = true
        ) {
          const headers = {
            Origin: config.corsOrigin,
          };

          if (session) {
            headers.Cookie = session.cookie;

            if (csrf) {
              headers['X-CSRF-Token'] =
                session.csrf;
            }
          }

          if (body !== undefined) {
            headers['Content-Type'] =
              'application/json';
          }

          const response = await fetch(
            `${base}/cash${path}`,
            {
              method,
              headers,

              ...(body !== undefined
                ? { body: JSON.stringify(body) }
                : {}),
            }
          );

          const result = await response.json();

          assert.equal(
            response.status,
            expected,
            `${method} ${path}: ${JSON.stringify(result)}`
          );

          return result;
        }

        try {
          // Segurança.

          await request(
            null, 'GET', '/registers',
            undefined, 401
          );

          await request(
            owner, 'POST', '/registers',
            { name: 'Sem CSRF' }, 403, false
          );

          await request(
            worker, 'POST', '/registers',
            { name: 'Sem permissão' }, 403
          );

          // Cadastro de dois caixas.

          const { register: first } = await request(
            owner, 'POST', '/registers',
            { name: 'Caixa principal' }, 201
          );

          const { register: second } = await request(
            owner, 'POST', '/registers',
            { name: 'Caixa secundário' }, 201
          );

          await request(
            owner, 'POST', '/registers',
            { name: 'Caixa principal' }, 409
          );

          // Abertura e idempotência.

          const opening = {
            cashRegisterId: first.id,
            openingAmount: '100.00',
            openingKey: randomUUID(),
          };

          const { session } = await request(
            owner, 'POST', '/sessions',
            opening, 201
          );

          const repeated = await request(
            owner, 'POST', '/sessions',
            opening, 201
          );

          assert.equal(
            repeated.session.id,
            session.id
          );

          await request(
            owner, 'POST', '/sessions',
            {
              ...opening,
              cashRegisterId: second.id,
              openingKey: randomUUID(),
            },
            409
          );

          await request(
            worker, 'POST', '/sessions',
            {
              ...opening,
              openingKey: randomUUID(),
            },
            409
          );

          // Dois operadores podem manter caixas distintos.

          const { session: workerSession } =
            await request(
              worker, 'POST', '/sessions',
              {
                cashRegisterId: second.id,
                openingAmount: '20.00',
                openingKey: randomUUID(),
              },
              201
            );

          assert.ok(workerSession.id);

          await request(
            owner, 'PATCH', `/registers/${first.id}`,
            { active: false }, 409
          );

          // Isolamento de arenas e operadores.

          const external = await request(
            outsider, 'GET', '/registers'
          );

          assert.equal(external.registers.length, 0);

          await request(
            outsider, 'GET', `/sessions/${session.id}`,
            undefined, 404
          );

          await request(
            worker, 'GET', `/sessions/${session.id}`,
            undefined, 404
          );

          const ownSessions = await request(
            worker, 'GET', '/sessions'
          );

          assert.equal(ownSessions.sessions.length, 1);

          // Suprimento.

          const supply = {
            type: 'SUPPLY',
            amount: '50.00',
            reason: 'Reforço de troco',
            operationKey: randomUUID(),
          };

          const { movement } = await request(
            owner, 'POST',
            `/sessions/${session.id}/movements`,
            supply, 201
          );

          const duplicate = await request(
            owner, 'POST',
            `/sessions/${session.id}/movements`,
            supply, 201
          );

          assert.equal(
            movement.id,
            duplicate.movement.id
          );

          // Sangria.

          const withdrawal = {
            type: 'WITHDRAWAL',
            amount: '30.00',
            reason: 'Retirada de numerário',
            operationKey: randomUUID(),
          };

          await request(
            owner, 'POST',
            `/sessions/${session.id}/movements`,
            withdrawal, 201
          );

          await request(
            owner, 'POST',
            `/sessions/${session.id}/movements`,
            {
              ...withdrawal,
              amount: '999.00',
              operationKey: randomUUID(),
            },
            409
          );

          // Saldo esperado: 100 + 50 - 30 = 120.

          const summary = await request(
            owner, 'GET',
            `/sessions/${session.id}/summary`
          );

          const cash = summary.balances.find(
            item => item.method === 'CASH'
          );

          assert.equal(cash.expectedAmount, '120.00');

          const history = await request(
            owner, 'GET',
            `/sessions/${session.id}/movements`
          );

          assert.equal(history.movements.length, 2);

          // Fechamento com divergência de R$ 1,00.

          const closing = {
            closingKey: randomUUID(),

            counts: [
              { method: 'CASH', countedAmount: '119.00' },
              { method: 'PIX', countedAmount: '0.00' },
              { method: 'DEBIT_CARD', countedAmount: '0.00' },
              { method: 'CREDIT_CARD', countedAmount: '0.00' },
            ],
          };

          await request(
            worker, 'POST',
            `/sessions/${session.id}/close`,
            closing, 403
          );

          await request(
            owner, 'POST',
            `/sessions/${session.id}/close`,
            closing, 400
          );

          closing.closingNote =
            'Diferença identificada na conferência';

          const closed = await request(
            owner, 'POST',
            `/sessions/${session.id}/close`,
            closing
          );

          assert.ok(closed.session.closedAt);

          assert.equal(
            moneyToCents(
              closed.counts.find(
                item => item.method === 'CASH'
              ).difference
            ),
            -100n
          );

          // Reenvio não duplica o fechamento.

          await request(
            owner, 'POST',
            `/sessions/${session.id}/close`,
            closing
          );

          assert.equal(
            await tx.cashClosingCount.count({
              where: {
                sessionId: session.id,
              },
            }),
            4
          );

          await request(
            owner, 'POST',
            `/sessions/${session.id}/movements`,
            {
              ...supply,
              operationKey: randomUUID(),
            },
            409
          );

          // Suspensão SaaS bloqueia novas operações,
          // mas permite encerrar caixas existentes.

          await changeSubscriptionStatus(
            db,
            platform.id,
            arenaA.arena.id,
            arenaA.subscription.id,
            'SUSPENDED'
          );

          await request(
            owner, 'POST', '/sessions',
            {
              ...opening,
              openingKey: randomUUID(),
            },
            409
          );

          await request(
            worker, 'POST',
            `/sessions/${workerSession.id}/movements`,
            {
              ...supply,
              operationKey: randomUUID(),
            },
            409
          );

          await request(
            owner, 'POST',
            `/sessions/${workerSession.id}/close`,
            {
              closingKey: randomUUID(),

              counts: [
                { method: 'CASH', countedAmount: '20.00' },
                { method: 'PIX', countedAmount: '0.00' },
                { method: 'DEBIT_CARD', countedAmount: '0.00' },
                { method: 'CREDIT_CARD', countedAmount: '0.00' },
              ],
            }
          );

          // Auditoria sem duplicação.

          assert.equal(
            await tx.auditEvent.count({
              where: {
                arenaId: arenaA.arena.id,
                entity: 'CashSession',
                entityId: session.id,
                action: 'CASH_CLOSE',
              },
            }),
            1
          );
        } finally {
          await new Promise(resolve =>
            server.close(resolve)
          );
        }

        throw ROLLBACK;

      }, { timeout: 60000 }),

      error => error === ROLLBACK
    );

    // Confirma que os dados sintéticos foram revertidos.

    assert.equal(
      await database.arena.count({
        where: {
          slug: `cash-a-${suffix}`,
        },
      }),
      0
    );

  } finally {
    await database.$disconnect();
  }
});