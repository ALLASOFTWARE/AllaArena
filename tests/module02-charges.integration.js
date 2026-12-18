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

const ROLLBACK = new Error('Rollback sintético');

test('Cobranças: integridade, isolamento e cancelamento', async () => {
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
    const [destination] = await database.$queryRaw`
      SELECT current_database() AS db
    `;

    assert.equal(
      destination.db,
      'alla_arena_test'
    );

    await assert.rejects(
      database.$transaction(async tx => {
        const db = {
          $transaction: fn => fn(tx),
          arena: tx.arena,
          user: tx.user,
          userSession: tx.userSession,
          charge: tx.charge,
          chargeOrigin: tx.chargeOrigin,
          $queryRaw: tx.$queryRaw.bind(tx),
        };

        // Preparação das arenas.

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
              slug: `charges-${letter}-${suffix}`,
              ownerName: 'Proprietário',
              ownerEmail: `${letter}-${suffix}@example.invalid`,
              ownerPassword: password,
            }
          );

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

        const arenaA = await makeArena('a');
        const arenaB = await makeArena('b');

        const actor = {
          arenaId: arenaA.arena.id,
          userId: arenaA.owner.id,
        };

        // Funcionário sem permissões financeiras.

        const role = await tx.role.findUniqueOrThrow({
          where: {
            arenaId_kind: {
              arenaId: arenaA.arena.id,
              kind: 'WAITER',
            },
          },
        });

        const employee = await createUser(
          db,
          actor,
          {
            name: 'Garçom',
            email: `employee-${suffix}@example.invalid`,
            password,
            roleId: role.id,
          }
        );

        // Clientes de arenas diferentes.

        const clientA = await tx.client.create({
          data: {
            arenaId: arenaA.arena.id,
            name: 'Cliente sintético A',
          },
        });

        const clientB = await tx.client.create({
          data: {
            arenaId: arenaB.arena.id,
            name: 'Cliente sintético B',
          },
        });

        async function authenticate(arena, user) {
          const issued = await createUserSession(
            db,
            {
              slug: arena.slug,
              email: user.email,
              password,
            }
          );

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

        // Servidor temporário.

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
            `${base}/charges${path}`,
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
          const input = {
            clientId: clientA.id,
            description: 'Cobrança sintética',
            amount: '60.00',
            competenceDate: '2000-01-01',
            dueDate: '2000-01-10',
            operationKey: randomUUID(),
          };

          // Segurança.

          await request(
            null, 'GET', '',
            undefined, 401
          );

          await request(
            worker, 'GET', '',
            undefined, 403
          );

          await request(
            worker, 'POST', '',
            input, 403
          );

          await request(
            owner, 'POST', '',
            input, 403, false
          );

          // Valores inválidos e isolamento do cliente.

          await request(
            owner, 'POST', '',
            { ...input, amount: '-10.00' },
            400
          );

          await request(
            owner, 'POST', '',
            { ...input, amount: 60 },
            400
          );

          await request(
            owner, 'POST', '',
            {
              ...input,
              competenceDate: '2026-02-30',
            },
            400
          );

          await request(
            owner, 'POST', '',
            { ...input, arenaId: arenaB.arena.id },
            400
          );

          await request(
            owner, 'POST', '',
            { ...input, clientId: clientB.id },
            404
          );

          // Cadastro válido.

          const { charge } = await request(
            owner, 'POST', '',
            input, 201
          );

          assert.equal(charge.amount, '60.00');

          assert.equal(
            charge.outstandingAmount,
            '60.00'
          );

          assert.equal(
            charge.paidAmount,
            '0.00'
          );

          assert.equal(
            charge.financialStatus,
            'OVERDUE'
          );

          // Idempotência.

          const repeated = await request(
            owner, 'POST', '',
            input, 201
          );

          assert.equal(
            repeated.charge.id,
            charge.id
          );

          await request(
            owner, 'POST', '',
            { ...input, amount: '90.00' },
            409
          );

          // Segunda cobrança, sem vencimento.

          const pending = await request(
            owner, 'POST', '',
            {
              ...input,
              description: 'Cobrança sem vencimento',
              amount: '25.00',
              dueDate: null,
              operationKey: randomUUID(),
            },
            201
          );

          assert.equal(
            pending.charge.financialStatus,
            'PENDING'
          );

          // Filtros.

          const overdue = await request(
            owner, 'GET', '?status=OVERDUE'
          );

          assert.equal(
            overdue.charges.length,
            1
          );

          const open = await request(
            owner, 'GET', '?status=OPEN'
          );

          assert.equal(
            open.charges.length,
            2
          );

          const search = await request(
            owner, 'GET', '?search=Cliente'
          );

          assert.equal(
            search.charges.length,
            2
          );

          // Isolamento de arenas.

          const external = await request(
            outsider, 'GET', ''
          );

          assert.equal(
            external.charges.length,
            0
          );

          await request(
            outsider, 'GET', `/${charge.id}`,
            undefined, 404
          );

          const cancellation = {
            cancelKey: randomUUID(),
            cancelReason: 'Cobrança incorreta',
          };

          await request(
            outsider, 'POST',
            `/${charge.id}/cancel`,
            cancellation, 404
          );

          // Cancelamento exige justificativa.

          await request(
            owner, 'POST',
            `/${charge.id}/cancel`,
            {
              ...cancellation,
              cancelReason: '',
            },
            400
          );

          const canceled = await request(
            owner, 'POST',
            `/${charge.id}/cancel`,
            cancellation
          );

          assert.equal(
            canceled.charge.status,
            'CANCELED'
          );

          assert.equal(
            canceled.charge.amount,
            '60.00'
          );

          assert.equal(
            canceled.charge.outstandingAmount,
            '0.00'
          );

          // Reenvio do cancelamento.

          await request(
            owner, 'POST',
            `/${charge.id}/cancel`,
            cancellation
          );

          await request(
            owner, 'POST',
            `/${charge.id}/cancel`,
            {
              ...cancellation,
              cancelKey: randomUUID(),
            },
            409
          );

          // Histórico e auditoria preservados.

          const canceledList = await request(
            owner, 'GET', '?status=CANCELED'
          );

          assert.equal(
            canceledList.charges.length,
            1
          );

          assert.equal(
            await tx.charge.count({
              where: {
                arenaId: arenaA.arena.id,
              },
            }),
            2
          );

          assert.equal(
            await tx.auditEvent.count({
              where: {
                arenaId: arenaA.arena.id,
                entity: 'Charge',
                entityId: charge.id,
                action: 'CANCEL',
              },
            }),
            1
          );

          // Cobrança não representa receita recebida.

          assert.equal(
            await tx.cashMovement.count({
              where: {
                arenaId: arenaA.arena.id,
              },
            }),
            0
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

    // Confirma o rollback dos dados sintéticos.

    assert.equal(
      await database.arena.count({
        where: {
          slug: `charges-a-${suffix}`,
        },
      }),
      0
    );

  } finally {
    await database.$disconnect();
  }
});
