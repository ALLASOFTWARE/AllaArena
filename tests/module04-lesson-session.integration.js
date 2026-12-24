import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';
import { createCashRegister, openCashSession } from '../src/services/caixaService.js';
import { todayBrazil } from '../src/utils/mensalidade.js';

import * as lessons from '../src/services/aulaService.js';

test('aulas avulsas: cobrança, fiado, recebimento e cancelamento', async () => {
  assert.equal(process.env.NODE_ENV, 'test');

  const database = createDatabase(loadConfig().databaseUrl);
  const rollback = new Error('Rollback sintético');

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
      let sequence = 0;

      const db = new Proxy(tx, {
        get(target, key) {
          if (key === '$transaction') {
            return async fn => {
              const point = 'lesson_test_' + (++sequence);

              await tx.$executeRawUnsafe('SAVEPOINT ' + point);

              try {
                const result = await fn(tx);

                await tx.$executeRawUnsafe(
                  'RELEASE SAVEPOINT ' + point
                );

                return result;
              } catch (error) {
                await tx.$executeRawUnsafe(
                  'ROLLBACK TO SAVEPOINT ' + point
                );

                await tx.$executeRawUnsafe(
                  'RELEASE SAVEPOINT ' + point
                );

                throw error;
              }
            };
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
          name: 'Teste aula avulsa',
          email: suffix + '@example.invalid',
          passwordHash: 'sintetico',
        },
      });

      const saasPlan = await createPlan(db, platform.id, {
        name: 'Plano ' + suffix,
        amount: '100.00',
        trialDays: 0,
        toleranceDays: 0,
        userLimit: 10,
        courtLimit: 5,
      });

      async function makeArena(letter) {
        const created = await createArena(db, platform.id, {
          name: 'Arena ' + letter,
          slug: 'lesson-charge-' + letter + '-' + suffix,
          ownerName: 'Proprietário',
          ownerEmail: letter + '-' + suffix + '@example.invalid',
          ownerPassword: 'Senha sintética exclusiva de teste',
        });

        await assignSubscription(db, platform.id, created.arena.id, {
          versionId: saasPlan.versions[0].id,
          status: 'ACTIVE',
        });

        return {
          arenaId: created.arena.id,
          userId: created.owner.id,
        };
      }

      const actor = await makeArena('a');
      const other = await makeArena('b');

      const noCredit = await tx.client.create({
        data: {
          arenaId: actor.arenaId,
          name: 'Aluno sem fiado',
          creditLimit: '0.00',
        },
      });

      const unlimited = await tx.client.create({
        data: {
          arenaId: actor.arenaId,
          name: 'Aluno com fiado',
        },
      });

      const plan = await lessons.createPlan(db, actor, {
        name: 'Aula avulsa',
        billingKind: 'PER_CLASS',
        amount: '30.00',
      });

      const group = await lessons.createClass(db, actor, {
        name: 'Iniciantes',
        modality: 'Beach Tennis',
        kind: 'COLLECTIVE',
        capacity: 8,
      });

      const yesterday = new Date(
        todayBrazil().getTime() - 86400000
      );

      const lessonDate = yesterday.toISOString().slice(0, 10);

      async function enrollment(client) {
        return tx.lessonEnrollment.create({
          data: {
            arenaId: actor.arenaId,
            clientId: client.id,
            lessonClassId: group.id,
            lessonPlanId: plan.id,
            billingKind: 'PER_CLASS',
            amount: '30.00',
            startDate: yesterday,
          },
        });
      }

      const first = await enrollment(noCredit);
      const second = await enrollment(unlimited);

      const register = await createCashRegister(db, actor, {
        name: 'Caixa teste',
      });

      const session = await openCashSession(db, actor, {
        cashRegisterId: register.id,
        openingAmount: '0.00',
        openingKey: randomUUID(),
      });

      const base = {
        lessonDate,
        startMinute: 600,
        operationKey: randomUUID(),
      };

      const payment = {
        sessionId: session.id,
        method: 'CASH',
        tenderedAmount: '50.00',
      };

      const launch = (id, data, who = actor) =>
        lessons.createLessonSessionCharge(db, who, id, data);

      // Limite zero impede deixar cobrança em aberto.

      await assert.rejects(
        launch(first.id, base),
        /Limite de fiado excedido/
      );

      // Isolamento entre arenas.

      await assert.rejects(
        launch(first.id, base, other),
        /Matrícula não encontrada/
      );

      // Caixa inexistente: não pode deixar cobrança residual.

      await assert.rejects(
        launch(first.id, {
          ...base,
          payment: {
            ...payment,
            sessionId: randomUUID(),
          },
        }),
        /Caixa aberto não encontrado/
      );

      // Pagamento imediato exige quitação integral.

      await assert.rejects(
        launch(first.id, {
          ...base,
          payment: {
            ...payment,
            tenderedAmount: '10.00',
          },
        }),
        /valor integral/
      );

      assert.equal(await tx.charge.count({
        where: { arenaId: actor.arenaId },
      }), 0);

      assert.equal(await tx.chargeOrigin.count({
        where: {
          arenaId: actor.arenaId,
          kind: 'LESSON_SESSION',
        },
      }), 0);

      assert.equal(await tx.payment.count({
        where: { arenaId: actor.arenaId },
      }), 0);

      // Cliente sem limite pode pagar integralmente.

      const directInput = { ...base, payment };

      const paid = await launch(first.id, directInput);

      assert.equal(paid.category, 'LESSON');
      assert.equal(paid.originKind, 'LESSON_SESSION');
      assert.equal(paid.amount, '30.00');
      assert.equal(paid.paidAmount, '30.00');
      assert.equal(paid.outstandingAmount, '0.00');

      const receipt = await tx.payment.findFirstOrThrow({
        where: { arenaId: actor.arenaId },
        include: { allocations: true },
      });

      assert.equal(receipt.amount.toFixed(2), '30.00');
      assert.equal(receipt.tenderedAmount.toFixed(2), '50.00');
      assert.equal(receipt.changeAmount.toFixed(2), '20.00');
      assert.equal(receipt.allocations[0].chargeId, paid.id);

      // Repetir a mesma operação não duplica o recebimento.

      assert.equal(
        (await launch(first.id, directInput)).id,
        paid.id
      );

      assert.equal(await tx.payment.count({
        where: { arenaId: actor.arenaId },
      }), 1);

      await assert.rejects(
        launch(first.id, {
          ...directInput,
          operationKey: randomUUID(),
        }),
        /já possui cobrança/
      );

      // Cobrança avulsa em aberto.

      const open = await launch(second.id, {
        ...base,
        operationKey: randomUUID(),
      });

      assert.equal(open.outstandingAmount, '30.00');
      assert.equal(open.paidAmount, '0.00');

      const listed = await lessons.listEnrollmentCharges(
        db, actor, second.id
      );

      assert.equal(listed.charges.length, 1);
      assert.equal(listed.charges[0].id, open.id);

      // Cancelamento não exclui o histórico.

      const canceled = await lessons.cancelLessonCharge(
        db, actor, second.id, open.id, {
          expectedVersion: open.version,
          cancelKey: randomUUID(),
          cancelReason: 'Teste',
        }
      );

      assert.equal(canceled.status, 'CANCELED');

      await assert.rejects(
        launch(second.id, {
          ...base,
          operationKey: randomUUID(),
        }),
        /já possui cobrança/
      );

      // Não cancela diretamente cobrança com recebimento.

      await assert.rejects(
        lessons.cancelLessonCharge(
          db, actor, first.id, paid.id, {
            expectedVersion: paid.version,
            cancelKey: randomUUID(),
            cancelReason: 'Teste',
          }
        ),
        /recebimentos/
      );

      // Aula futura não pode ser cobrada como realizada.

      const tomorrow = new Date(
        todayBrazil().getTime() + 86400000
      ).toISOString().slice(0, 10);

      await assert.rejects(
        launch(second.id, {
          lessonDate: tomorrow,
          startMinute: 600,
          operationKey: randomUUID(),
        }),
        /futur|realizada/i
      );

      await tx.$executeRawUnsafe(
        'SET CONSTRAINTS ALL IMMEDIATE'
      );

      throw rollback;
    }, {
      isolationLevel: 'ReadCommitted',
      timeout: 60000,
    }), error => error === rollback);
  } finally {
    await database.$disconnect();
  }
});
