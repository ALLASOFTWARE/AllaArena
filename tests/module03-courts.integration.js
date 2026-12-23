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

test('quadras: cadastro, limite e isolamento', async () => {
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
        modalities: ['Beach Tennis', 'Futevôlei'],
        hourlyRate: '60.50',
      };

      const first = await service.createCourt(db, actor, input);
      assert.equal(first.hourlyRate, '60.50');

      await assert.rejects(
        service.createCourt(db, actor, {
          ...input, name: 'quadra 1',
        }),
        /Já existe/
      );

      const foreign = await service.createCourt(db, other, input);

      const second = await service.createCourt(db, actor, {
        ...input, name: 'Quadra 2',
      });

      await assert.rejects(
        service.createCourt(db, actor, {
          ...input, name: 'Quadra 3',
        }),
        /Limite de quadras/
      );

      assert.equal(
        (await service.listCourts(db, actor)).courts.length, 2
      );

      assert.equal(
        (await service.listCourts(db, other)).courts.length, 1
      );

      const update = {
        ...input,
        active: true,
        expectedUpdatedAt: first.updatedAt.toISOString(),
      };

      await assert.rejects(
        service.updateCourt(db, other, first.id, update),
        /Quadra não encontrada/
      );

      const edited = await service.updateCourt(
        db, actor, first.id, {
          ...update, hourlyRate: '75.25',
        }
      );

      assert.equal(edited.hourlyRate, '75.25');

      const inactive = await service.updateCourt(
        db, actor, second.id, {
          ...input,
          name: second.name,
          active: false,
          expectedUpdatedAt: second.updatedAt.toISOString(),
        }
      );

      assert.equal(inactive.active, false);

      await service.createCourt(db, actor, {
        ...input, name: 'Quadra 3',
      });

      await assert.rejects(
        service.updateCourt(db, actor, second.id, {
          ...input,
          name: second.name,
          active: true,
          expectedUpdatedAt: inactive.updatedAt.toISOString(),
        }),
        /Limite de quadras/
      );

      const p = await association.createPlan(db, actor, {
        name: 'Plano mensal',
        amount: '60.00',
        dueDay: 10,
      });

      const group = await association.createGroup(db, actor, {
        name: 'Grupo A',
        planId: p.id,
        schedules: [{
          weekDay: 1,
          startMinute: 1080,
          endMinute: 1200,
        }],
      });

      await tx.$executeRawUnsafe('SAVEPOINT foreign_court');

      let foreignError;

      try {
        await tx.associationGroup.update({
          where: { id: group.id },
          data: { courtId: foreign.id },
        });

        await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
      } catch (error) {
        foreignError = error;
      } finally {
        await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT foreign_court');
        await tx.$executeRawUnsafe('RELEASE SAVEPOINT foreign_court');
      }

      assert.ok(foreignError);

      await tx.associationGroup.update({
        where: { id: group.id },
        data: { courtId: first.id },
      });

      await assert.rejects(
        service.updateCourt(db, actor, first.id, {
          ...input,
          active: false,
          expectedUpdatedAt: edited.updatedAt.toISOString(),
        }),
        /Desvincule os grupos/
      );

      const role = await tx.role.findUniqueOrThrow({
        where: {
          arenaId_kind: {
            arenaId: actor.arenaId,
            kind: 'WAITER',
          },
        },
      });

      const waiter = await tx.user.create({
        data: {
          arenaId: actor.arenaId,
          roleId: role.id,
          name: 'Garçom',
          email: 'waiter-' + suffix + '@example.invalid',
          passwordHash: 'sintetico',
        },
      });

      await assert.rejects(
        service.listCourts(db, {
          arenaId: actor.arenaId,
          userId: waiter.id,
        }),
        /Acesso negado/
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
