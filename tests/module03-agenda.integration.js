import * as agenda from '../src/services/agendaService.js';
import { todayBrazil } from '../src/utils/mensalidade.js';
import { addDays, civilDate } from '../src/utils/agenda.js';

import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';
import * as service from '../src/services/quadraService.js';
import * as association from '../src/services/associacaoService.js';

const rollback = new Error('Rollback sintético');

test('agenda: reservas, associações, liberações e conflitos', async () => {
  assert.equal(process.env.NODE_ENV, 'test');

  const database = createDatabase(loadConfig().databaseUrl);

  try {
    const [dest] = await database.$queryRaw`
      SELECT current_database() AS db,
             current_user AS username,
             host(inet_server_addr()) AS address
    `;

    assert.equal(dest.db, 'alla_arena_test');
    assert.equal(dest.username, 'arena_test');
    assert.equal(dest.address, '127.0.0.1');

    await assert.rejects(database.$transaction(async tx => {
      const db = new Proxy(tx, {
        get(target, key) {
          if (key === '$transaction') return fn => fn(tx);
          const value = target[key];
          return typeof value === 'function'
            ? value.bind(target) : value;
        },
      });

      const suffix = randomUUID();

      const platform = await tx.platformUser.create({
        data: {
          name: 'Teste quadras',
          email: suffix + '@example.invalid',
          passwordHash: 'sintetico',
        },
      });

      const plan = await createPlan(db, platform.id, {
        name: 'Plano ' + suffix,
        amount: '100.00',
        trialDays: 0,
        toleranceDays: 0,
        userLimit: 10,
        courtLimit: 2,
      });

      async function makeArena(name) {
        const result = await createArena(db, platform.id, {
          name: 'Arena ' + name,
          slug: 'court-' + name + '-' + suffix,
          ownerName: 'Proprietário',
          ownerEmail: name + '-' + suffix + '@example.invalid',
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

      const actor = await makeArena('a');
      const other = await makeArena('b');


      const input = {
        name: 'Quadra 1',
        modalities: ['Beach Tennis'],
        hourlyRate: '60.50',
      };

      const court = await service.createCourt(db, actor, input);
      const foreign = await service.createCourt(db, other, input);

      const today = todayBrazil();
      const offset = (1 - today.getUTCDay() + 7) % 7 || 7;
      const monday = addDays(today, offset);
      const nextMonday = addDays(monday, 7);

      const date = civilDate(monday);
      const nextDate = civilDate(nextMonday);

      const p = await association.createPlan(db, actor, {
        name: 'Plano mensal',
        amount: '60.00',
        dueDay: 10,
      });

      const group = await association.createGroup(db, actor, {
        name: 'Grupo Beach Tennis',
        planId: p.id,
        schedules: [{
          weekDay: 1,
          startMinute: 1080,
          endMinute: 1200,
        }],
      });

      const linked = await agenda.linkGroup(db, actor, group.id, {
        courtId: court.id,
        expectedUpdatedAt: group.updatedAt.toISOString(),
      });

      const calendar = await agenda.listAgenda(db, actor, {
        from: date,
        to: nextDate,
      });

      assert.equal(calendar.events.filter(
        e => e.kind === 'ASSOCIATION'
      ).length, 2);

      const booking = {
        courtId: court.id,
        name: 'Cliente avulso',
        date,
        startMinute: 1080,
        endMinute: 1140,
        operationKey: randomUUID(),
      };

      await assert.rejects(
        agenda.createReservation(db, actor, booking),
        /Horário ocupado por associação/
      );

      await assert.rejects(
        agenda.createReservation(db, actor, {
          ...booking,
          courtId: foreign.id,
        }),
        /Quadra não encontrada/
      );

      const release = {
        date,
        startMinute: 1080,
        endMinute: 1200,
        released: true,
      };

      await agenda.releaseOccurrence(db, actor, group.id, release);

      const [reserved] = await agenda.createReservation(
        db, actor, booking
      );

      assert.equal(reserved.amount, '60.50');

      const [replay] = await agenda.createReservation(
        db, actor, booking
      );

      assert.equal(replay.id, reserved.id);

      await assert.rejects(
        agenda.releaseOccurrence(db, actor, group.id, {
          ...release, released: false,
        }),
        /Horário ocupado por outra reserva/
      );

      await assert.rejects(
        agenda.createReservation(db, actor, {
          ...booking,
          date: nextDate,
          operationKey: randomUUID(),
        }),
        /Horário ocupado por associação/
      );

      const invalidBatch = {
        ...booking,
        startMinute: 1140,
        endMinute: 1170,
        weeks: 2,
        operationKey: randomUUID(),
      };

      await assert.rejects(
        agenda.createReservation(db, actor, invalidBatch),
        /Horário ocupado por associação/
      );

      assert.equal(
        await tx.courtReservation.count({
          where: {
            arenaId: actor.arenaId,
            operationKey: invalidBatch.operationKey,
          },
        }),
        0
      );

      const recurring = await agenda.createReservation(
        db, actor, {
          ...booking,
          startMinute: 960,
          endMinute: 1020,
          weeks: 2,
          operationKey: randomUUID(),
        }
      );

      assert.equal(recurring.length, 2);
      assert.equal(recurring[1].date, nextDate);

      const moved = await agenda.moveReservation(
        db, actor, recurring[0].id, {
          courtId: court.id,
          date: civilDate(addDays(monday, 1)),
          startMinute: 960,
          endMinute: 1020,
          expectedVersion: recurring[0].version,
        }
      );

      assert.equal(moved.date, civilDate(addDays(monday, 1)));

      await agenda.cancelReservation(db, actor, reserved.id, {
        expectedVersion: reserved.version,
      });

      await agenda.releaseOccurrence(db, actor, group.id, {
        ...release, released: false,
      });

      await assert.rejects(
        agenda.createReservation(db, actor, {
          ...booking, operationKey: randomUUID(),
        }),
        /Horário ocupado por associação/
      );

      await assert.rejects(
        association.updateGroup(db, actor, group.id, {
          name: group.name,
          planId: p.id,
          active: true,
          expectedUpdatedAt: linked.updatedAt.toISOString(),
          schedules: [
            { weekDay: 1, startMinute: 960, endMinute: 1020 },
            { weekDay: 1, startMinute: 1080, endMinute: 1200 },
          ],
        }),
        /Conflito com reserva/
      );

      assert.equal(
        (await agenda.listAgenda(db, other, {
          from: date, to: nextDate,
        })).events.length,
        0
      );

      await assert.rejects(
        service.updateCourt(db, actor, court.id, {
          ...input,
          active: false,
          expectedUpdatedAt: court.updatedAt.toISOString(),
        }),
        /A quadra possui reservas futuras/
      );

      await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;

      throw rollback;
    }, {
      timeout: 60000,
      isolationLevel: 'ReadCommitted',
    }), error => error === rollback);
  } finally {
    await database.$disconnect();
  }
});

test('agenda: duas conexões não reservam o mesmo horário', async () => {
  assert.equal(process.env.NODE_ENV, 'test');

  const config = loadConfig();
  const a = createDatabase(config.databaseUrl);
  const b = createDatabase(config.databaseUrl);

  let arenaId;

  try {
    const [destination] = await a.$queryRaw`
      SELECT current_database() AS db,
             current_user AS username,
             host(inet_server_addr()) AS address
    `;

    assert.equal(destination.db, 'alla_arena_test');
    assert.equal(destination.username, 'arena_test');
    assert.equal(destination.address, '127.0.0.1');

    const suffix = randomUUID();

    const platform = await a.platformUser.create({
      data: {
        name: 'Teste concorrência',
        email: suffix + '@example.invalid',
        passwordHash: 'sintetico',
      },
    });

    const plan = await createPlan(a, platform.id, {
      name: 'Concorrência ' + suffix,
      amount: '100.00',
      trialDays: 0,
      toleranceDays: 0,
      userLimit: 10,
      courtLimit: 2,
    });

    const result = await createArena(a, platform.id, {
      name: 'Arena sintética de concorrência',
      slug: 'agenda-race-' + suffix,
      ownerName: 'Teste',
      ownerEmail: 'owner-' + suffix + '@example.invalid',
      ownerPassword: 'Senha sintética exclusiva de teste',
    });

    arenaId = result.arena.id;

    await assignSubscription(a, platform.id, arenaId, {
      versionId: plan.versions[0].id,
      status: 'ACTIVE',
    });

    const actor = { arenaId, userId: result.owner.id };

    const court = await service.createCourt(a, actor, {
      name: 'Quadra',
      modalities: ['Beach Tennis'],
      hourlyRate: '60.00',
    });

    const input = {
      courtId: court.id,
      name: 'Cliente sintético',
      date: civilDate(addDays(todayBrazil(), 1)),
      startMinute: 1080,
      endMinute: 1140,
    };

    const results = await Promise.allSettled([
      agenda.createReservation(a, actor, {
        ...input, operationKey: randomUUID(),
      }),
      agenda.createReservation(b, actor, {
        ...input, operationKey: randomUUID(),
      }),
    ]);

    assert.equal(
      results.filter(r => r.status === 'fulfilled').length,
      1
    );

    const rejected = results.filter(r => r.status === 'rejected');
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0].reason.status, 409);

    assert.equal(
      await a.courtReservation.count({
        where: { arenaId, canceledAt: null },
      }),
      1
    );
  } finally {
    try {
      if (arenaId) {
        await a.arena.update({
          where: { id: arenaId },
          data: { active: false },
        });
      }
    } finally {
      await Promise.all([a.$disconnect(), b.$disconnect()]);
    }
  }
});
