import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';

import * as lessons from '../src/services/aulaService.js';

test('matrículas: concorrência de vagas e duplicidade', async () => {
  assert.equal(process.env.NODE_ENV, 'test');

  const config = loadConfig();

  const database = createDatabase(config.databaseUrl);
  const connectionA = createDatabase(config.databaseUrl);
  const connectionB = createDatabase(config.databaseUrl);

  const connections = [
    database,
    connectionA,
    connectionB,
  ];

  let fixture = null;

  try {
    // Verifica o destino e as conexões independentes.

    const destinations = await Promise.all(
      connections.map(db => db.$queryRaw`
        SELECT
          current_database() AS db,
          current_user AS username,
          host(inet_server_addr()) AS address,
          pg_backend_pid() AS pid
      `)
    );

    for (const [dest] of destinations) {
      assert.equal(dest.db, 'alla_arena_test');
      assert.equal(dest.username, 'arena_test');
      assert.equal(dest.address, '127.0.0.1');
    }

    assert.equal(
      new Set(destinations.map(rows => rows[0].pid)).size,
      connections.length
    );

    // Cria exclusivamente registros sintéticos.

    fixture = await database.$transaction(async tx => {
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
      const slug = 'enroll-race-' + suffix;

      const platform = await tx.platformUser.create({
        data: {
          name: 'Teste concorrência de matrículas',
          email: suffix + '@example.invalid',
          passwordHash: 'sintetico',
        },
      });

      const subscriptionPlan = await createPlan(
        db, platform.id, {
          name: 'Plano concorrência ' + suffix,
          amount: '100.00',
          trialDays: 0,
          toleranceDays: 0,
          userLimit: 10,
          courtLimit: 5,
        }
      );

      const arena = await createArena(db, platform.id, {
        name: 'Arena concorrência',
        slug,
        ownerName: 'Dono teste',
        ownerEmail: suffix + '-owner@example.invalid',
        ownerPassword: 'Senha sintética exclusiva de teste',
      });

      await assignSubscription(
        db, platform.id, arena.arena.id, {
          versionId: subscriptionPlan.versions[0].id,
          status: 'ACTIVE',
        }
      );

      const actor = {
        arenaId: arena.arena.id,
        userId: arena.owner.id,
      };

      const plan = await lessons.createPlan(db, actor, {
        name: 'Plano mensal',
        billingKind: 'MONTHLY',
        amount: '100.00',
        dueDay: 10,
      });

      const individual = await lessons.createClass(db, actor, {
        name: 'Turma individual',
        modality: 'Beach Tennis',
        kind: 'INDIVIDUAL',
      });

      const collective = await lessons.createClass(db, actor, {
        name: 'Turma coletiva',
        modality: 'Beach Tennis',
        kind: 'COLLECTIVE',
      });

      const studentA = await tx.client.create({
        data: {
          arenaId: actor.arenaId,
          name: 'Aluno A',
        },
      });

      const studentB = await tx.client.create({
        data: {
          arenaId: actor.arenaId,
          name: 'Aluno B',
        },
      });

      return {
        actor,
        slug,
        platformId: platform.id,
        subscriptionPlanId: subscriptionPlan.id,
        planId: plan.id,
        individualId: individual.id,
        collectiveId: collective.id,
        studentAId: studentA.id,
        studentBId: studentB.id,
      };
    }, {
      isolationLevel: 'ReadCommitted',
      timeout: 60000,
    });

    const { actor } = fixture;

    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date())
        .map(p => [p.type, p.value])
    );

    const startDate =
      `${parts.year}-${parts.month}-${parts.day}`;

    const input = {
      lessonClassId: fixture.individualId,
      lessonPlanId: fixture.planId,
      startDate,
    };

    // Duas conexões disputam uma única vaga.

    const capacityResults = await Promise.allSettled([
      lessons.createEnrollment(connectionA, actor, {
        ...input,
        clientId: fixture.studentAId,
      }),

      lessons.createEnrollment(connectionB, actor, {
        ...input,
        clientId: fixture.studentBId,
      }),
    ]);

    assert.equal(
      capacityResults.filter(r => r.status === 'fulfilled').length,
      1
    );

    const capacityFailure = capacityResults.find(
      r => r.status === 'rejected'
    );

    assert.equal(capacityFailure.reason.status, 409);

    assert.match(
      capacityFailure.reason.message,
      /Turma sem vagas/
    );

    assert.equal(await database.lessonEnrollment.count({
      where: {
        arenaId: actor.arenaId,
        lessonClassId: fixture.individualId,
      },
    }), 1);

    // Duas conexões tentam criar a mesma matrícula.

    const duplicateInput = {
      ...input,
      lessonClassId: fixture.collectiveId,
      clientId: fixture.studentAId,
    };

    const duplicateResults = await Promise.allSettled([
      lessons.createEnrollment(
        connectionA, actor, duplicateInput
      ),

      lessons.createEnrollment(
        connectionB, actor, duplicateInput
      ),
    ]);

    assert.equal(
      duplicateResults.filter(r => r.status === 'fulfilled').length,
      1
    );

    const duplicateFailure = duplicateResults.find(
      r => r.status === 'rejected'
    );

    assert.equal(duplicateFailure.reason.status, 409);

    assert.match(
      duplicateFailure.reason.message,
      /Cliente já possui matrícula/
    );

    assert.equal(await database.lessonEnrollment.count({
      where: {
        arenaId: actor.arenaId,
        lessonClassId: fixture.collectiveId,
        clientId: fixture.studentAId,
      },
    }), 1);

    assert.equal(await database.lessonEnrollment.count({
      where: { arenaId: actor.arenaId },
    }), 2);

  } finally {
    try {
      // Limpeza limitada às identificações da fixture.

      if (fixture) {
        const arenaId = fixture.actor.arenaId;

        await database.$transaction(async tx => {
          const arena = await tx.arena.findUniqueOrThrow({
            where: { id: arenaId },
            select: { slug: true },
          });

          assert.equal(arena.slug, fixture.slug);

          await tx.auditEvent.deleteMany({
            where: {
              OR: [
                { arenaId },
                { platformUserId: fixture.platformId },
              ],
            },
          });

          await tx.lessonEnrollment.deleteMany({
            where: { arenaId },
          });

          await tx.lessonClass.deleteMany({
            where: { arenaId },
          });

          await tx.lessonPlan.deleteMany({
            where: { arenaId },
          });

          await tx.client.deleteMany({
            where: { arenaId },
          });

          await tx.subscription.deleteMany({
            where: { arenaId },
          });

          await tx.user.deleteMany({
            where: { arenaId },
          });

          await tx.rolePermission.deleteMany({
            where: { arenaId },
          });

          await tx.role.deleteMany({
            where: { arenaId },
          });

          await tx.arena.delete({
            where: { id: arenaId },
          });

          await tx.saasPlanVersion.deleteMany({
            where: {
              planId: fixture.subscriptionPlanId,
            },
          });

          await tx.saasPlan.delete({
            where: { id: fixture.subscriptionPlanId },
          });

          await tx.platformUser.delete({
            where: { id: fixture.platformId },
          });
        }, {
          timeout: 60000,
        });
      }
    } finally {
      await Promise.all(
        connections.map(db => db.$disconnect())
      );
    }
  }
});
