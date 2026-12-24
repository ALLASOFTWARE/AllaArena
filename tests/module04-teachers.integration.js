import * as lessons from '../src/services/aulaService.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';

import * as service from '../src/services/professorService.js';

test('professores: cadastro, edição, permissões, auditoria e isolamento', async () => {
  assert.equal(process.env.NODE_ENV, 'test');

  const database = createDatabase(loadConfig().databaseUrl);
  const rollback = new Error('Rollback sintético');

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
            ? value.bind(target)
            : value;
        },
      });

      const suffix = randomUUID();

      const platform = await tx.platformUser.create({
        data: {
          name: 'Teste professores',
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
        courtLimit: 5,
      });

      async function makeArena(n) {
        const result = await createArena(db, platform.id, {
          name: 'Arena ' + n,
          slug: 'teachers-' + n + '-' + suffix,
          ownerName: 'Dono',
          ownerEmail: n + '-' + suffix + '@example.invalid',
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

      const teacher = await service.createTeacher(db, actor, {
        name: 'Professor João',
        phone: '(83) 99999-1234',
      });

      assert.equal(teacher.active, true);
      assert.equal(teacher.version, 1);
      assert.equal(teacher.phone, '83999991234');

      // Nomes iguais são permitidos.

      const homonym = await service.createTeacher(db, actor, {
        name: 'Professor João',
      });

      assert.notEqual(teacher.id, homonym.id);

      const foreign = await service.createTeacher(db, other, {
        name: 'Professor externo',
      });

      const listed = await service.listTeachers(db, actor);

      assert.equal(listed.teachers.length, 2);

      assert.ok(
        listed.teachers.every(t => t.id !== foreign.id)
      );

      await assert.rejects(
        service.getTeacher(db, other, teacher.id),
        /Professor não encontrado/
      );

      await assert.rejects(
        service.updateTeacher(db, other, teacher.id, {
          name: 'Alteração externa',
          active: true,
          expectedVersion: teacher.version,
        }),
        /Professor não encontrado/
      );

      const updated = await service.updateTeacher(
        db, actor, teacher.id, {
          name: 'Professor João',
          phone: teacher.phone,
          active: false,
          expectedVersion: teacher.version,
        }
      );

      assert.equal(updated.active, false);
      assert.equal(updated.version, 2);

      await assert.rejects(
        service.updateTeacher(db, actor, teacher.id, {
          name: 'Versão antiga',
          active: true,
          expectedVersion: 1,
        }),
        /Professor alterado/
      );

      assert.equal(
        (await service.listTeachers(db, actor))
          .teachers.length,
        1
      );

      assert.equal(
        (await service.listTeachers(db, actor, {
          status: 'INACTIVE',
        })).teachers[0].id,
        teacher.id
      );

      // Usuário sem autorização.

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

      const restricted = {
        arenaId: actor.arenaId,
        userId: waiter.id,
      };

      await assert.rejects(
        service.listTeachers(db, restricted),
        /Acesso negado/
      );

      // Permissão somente de leitura.

      await tx.userPermission.create({
        data: {
          arenaId: actor.arenaId,
          userId: waiter.id,
          permission: 'lessons.read',
          allowed: true,
        },
      });

      assert.equal(
        (await service.listTeachers(db, restricted))
          .teachers.length,
        1
      );

      await assert.rejects(
        service.createTeacher(db, restricted, {
          name: 'Sem autorização',
        }),
        /Acesso negado/
      );

      // Cadastro e inativação registrados na auditoria.

      assert.equal(await tx.auditEvent.count({
        where: {
          arenaId: actor.arenaId,
          entity: 'Teacher',
        },
      }), 3);

      // PLANOS DE AULA

      const monthlyInput = {
        name: 'Plano mensal',
        billingKind: 'MONTHLY',
        amount: '120.50',
        dueDay: 10,
      };

      const monthlyPlan = await lessons.createPlan(
        db, actor, monthlyInput
      );

      assert.equal(monthlyPlan.amount, '120.50');
      assert.equal(monthlyPlan.dueDay, 10);

      await assert.rejects(
        lessons.createPlan(db, actor, {
          ...monthlyInput,
          name: 'PLANO MENSAL',
        }),
        /Nome de plano já cadastrado/
      );

      const perClassPlan = await lessons.createPlan(db, actor, {
        name: 'Aula avulsa',
        billingKind: 'PER_CLASS',
        amount: '30.00',
      });

      assert.equal(perClassPlan.dueDay, null);

      assert.equal(
        (await lessons.listPlans(db, actor, {
          billingKind: 'PER_CLASS',
        })).plans[0].id,
        perClassPlan.id
      );

      assert.equal(
        (await lessons.listPlans(db, other)).plans.length,
        0
      );

      const updatedPlan = await lessons.updatePlan(
        db, actor, monthlyPlan.id, {
          ...monthlyInput,
          amount: '150.00',
          active: true,
          expectedVersion: monthlyPlan.version,
        }
      );

      assert.equal(updatedPlan.amount, '150.00');
      assert.equal(updatedPlan.version, 2);

      // TURMAS

      const classInput = {
        name: 'Beach Tennis iniciante',
        modality: 'Beach Tennis',
        kind: 'COLLECTIVE',
        capacity: 8,
      };

      await assert.rejects(
        lessons.createClass(db, actor, {
          ...classInput,
          teacherId: foreign.id,
        }),
        /Professor não encontrado/
      );

      await assert.rejects(
        lessons.createClass(db, actor, {
          ...classInput,
          teacherId: teacher.id,
        }),
        /Professor inativo/
      );

      const group = await lessons.createClass(db, actor, {
        ...classInput,
        teacherId: homonym.id,
      });

      assert.equal(group.capacity, 8);
      assert.equal(group.teacher.id, homonym.id);

      assert.equal(
        (await lessons.listClasses(db, other)).classes.length,
        0
      );

      // Não permite inativar professor com turma ativa.

      await assert.rejects(
        service.updateTeacher(db, actor, homonym.id, {
          name: homonym.name,
          active: false,
          expectedVersion: homonym.version,
        }),
        /Professor possui turmas ativas/
      );

      const endedClass = await lessons.updateClass(
        db, actor, group.id, {
          ...classInput,
          teacherId: homonym.id,
          active: false,
          expectedVersion: group.version,
        }
      );

      assert.equal(endedClass.active, false);

      const inactiveTeacher = await service.updateTeacher(
        db, actor, homonym.id, {
          name: homonym.name,
          active: false,
          expectedVersion: homonym.version,
        }
      );

      assert.equal(inactiveTeacher.active, false);

      // Impede reativar turma com professor inativo.

      await assert.rejects(
        lessons.updateClass(db, actor, group.id, {
          ...classInput,
          teacherId: homonym.id,
          active: true,
          expectedVersion: endedClass.version,
        }),
        /Professor inativo/
      );

      // Turma individual sem professor definido.

      const individual = await lessons.createClass(db, actor, {
        name: 'Aula individual',
        modality: 'Beach Tennis',
        kind: 'INDIVIDUAL',
      });

      assert.equal(individual.capacity, 1);
      assert.equal(individual.teacherId, null);

      // Somente leitura não permite criar planos.

      await lessons.listPlans(db, restricted);

      await assert.rejects(
        lessons.createPlan(db, restricted, monthlyInput),
        /Acesso negado/
      );

      // Cadastros não geram cobranças ou pagamentos.

      assert.equal(await tx.charge.count({
        where: { arenaId: actor.arenaId },
      }), 0);

      assert.equal(await tx.payable.count({
        where: { arenaId: actor.arenaId },
      }), 0);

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
