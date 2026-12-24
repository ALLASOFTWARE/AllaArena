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

      // MATRÍCULAS: INTEGRIDADE DO BANCO

      const enrollmentClient = await tx.client.create({
        data: {
          arenaId: actor.arenaId,
          name: 'Aluno de teste',
        },
      });

      const enrollmentSecondClient = await tx.client.create({
        data: {
          arenaId: actor.arenaId,
          name: 'Segundo aluno de teste',
        },
      });

      const enrollmentForeignClient = await tx.client.create({
        data: {
          arenaId: other.arenaId,
          name: 'Aluno de outra arena',
        },
      });

      const enrollmentGroup = await lessons.createClass(db, actor, {
        name: 'Turma de matrículas',
        modality: 'Beach Tennis',
        kind: 'COLLECTIVE',
        capacity: 5,
      });

      const enrollmentForeignClass = await tx.lessonClass.create({
        data: {
          arenaId: other.arenaId,
          name: 'Turma de outra arena',
          modality: 'Beach Tennis',
          kind: 'INDIVIDUAL',
          capacity: 1,
        },
      });

      const enrollmentForeignPlan = await tx.lessonPlan.create({
        data: {
          arenaId: other.arenaId,
          name: 'Plano de outra arena',
          billingKind: 'MONTHLY',
          amount: '100.00',
          dueDay: 10,
        },
      });

      const enrollment = await tx.lessonEnrollment.create({
        data: {
          arenaId: actor.arenaId,
          clientId: enrollmentClient.id,
          lessonClassId: individual.id,
          lessonPlanId: monthlyPlan.id,
          billingKind: 'MONTHLY',
          amount: '135.25',
          dueDay: 12,
          startDate: new Date('2026-12-24T00:00:00.000Z'),
        },
      });

      assert.equal(enrollment.amount.toFixed(2), '135.25');
      assert.equal(enrollment.dueDay, 12);
      assert.equal(enrollment.status, 'ACTIVE');
      assert.equal(enrollment.version, 1);

      // Mesmo cliente pode possuir matrículas em turmas diferentes.

      const secondEnrollment = await tx.lessonEnrollment.create({
        data: {
          arenaId: actor.arenaId,
          clientId: enrollmentClient.id,
          lessonClassId: enrollmentGroup.id,
          lessonPlanId: monthlyPlan.id,
          billingKind: 'MONTHLY',
          amount: '150.00',
          dueDay: 10,
          startDate: new Date('2026-12-24T00:00:00.000Z'),
        },
      });

      assert.notEqual(secondEnrollment.id, enrollment.id);

      // Inserções inválidas devem falhar no próprio PostgreSQL.
      // Savepoints preservam a transação após falhas esperadas.

      async function insertEnrollment(overrides = {}) {
        const data = {
          id: randomUUID(),
          arenaId: actor.arenaId,
          clientId: enrollmentSecondClient.id,
          lessonClassId: enrollmentGroup.id,
          lessonPlanId: monthlyPlan.id,
          billingKind: 'MONTHLY',
          amount: '100.00',
          dueDay: 10,
          startDate: '2026-12-24',
          endDate: null,
          status: 'ACTIVE',
          version: 1,
          ...overrides,
        };

        await tx.$executeRaw`
          INSERT INTO "LessonEnrollment" (
            "id", "arenaId", "clientId",
            "lessonClassId", "lessonPlanId",
            "billingKind", "amount", "dueDay",
            "startDate", "endDate", "status",
            "version", "updatedAt"
          ) VALUES (
            ${data.id}::uuid,
            ${data.arenaId}::uuid,
            ${data.clientId}::uuid,
            ${data.lessonClassId}::uuid,
            ${data.lessonPlanId}::uuid,
            ${data.billingKind}::"LessonBillingKind",
            ${data.amount}::numeric,
            ${data.dueDay}::integer,
            ${data.startDate}::date,
            ${data.endDate}::date,
            ${data.status}::"LessonEnrollmentStatus",
            ${data.version}::integer,
            CURRENT_TIMESTAMP
          )
        `;
      }

      async function rejectEnrollment(overrides, code) {
        await tx.$executeRawUnsafe('SAVEPOINT enrollment_check');

        try {
          await assert.rejects(
            insertEnrollment(overrides),
            error =>
              String(error.meta?.code) === code ||
              error.message.includes('Code: `' + code + '`')
          );
        } finally {
          await tx.$executeRawUnsafe(
            'ROLLBACK TO SAVEPOINT enrollment_check'
          );

          await tx.$executeRawUnsafe(
            'RELEASE SAVEPOINT enrollment_check'
          );
        }
      }

      // Impede matrícula duplicada na mesma turma.

      await rejectEnrollment({
        clientId: enrollmentClient.id,
        lessonClassId: individual.id,
      }, '23505');

      // Impede vínculos cruzados entre arenas.

      await rejectEnrollment({
        clientId: enrollmentForeignClient.id,
      }, '23503');

      await rejectEnrollment({
        lessonClassId: enrollmentForeignClass.id,
      }, '23503');

      await rejectEnrollment({
        lessonPlanId: enrollmentForeignPlan.id,
      }, '23503');

      // Integridade dos valores e vencimentos.

      await rejectEnrollment({ amount: '0.00' }, '23514');
      await rejectEnrollment({ amount: '-10.00' }, '23514');
      await rejectEnrollment({ dueDay: null }, '23514');
      await rejectEnrollment({ dueDay: 32 }, '23514');

      await rejectEnrollment({
        billingKind: 'PER_CLASS',
        dueDay: 10,
      }, '23514');

      // Integridade da situação e das datas.

      await rejectEnrollment({
        status: 'ENDED',
        endDate: null,
      }, '23514');

      await rejectEnrollment({
        status: 'ENDED',
        endDate: '2026-12-23',
      }, '23514');

      await rejectEnrollment({
        status: 'ACTIVE',
        endDate: '2026-12-23',
      }, '23514');

      await rejectEnrollment({
        status: 'CANCELED',
      }, '23514');

      await rejectEnrollment({ version: 0 }, '23514');

      // Encerramento futuro e cancelamento antes do início.

      const scheduledEnrollment =
        await tx.lessonEnrollment.create({
          data: {
            arenaId: actor.arenaId,
            clientId: enrollmentSecondClient.id,
            lessonClassId: enrollmentGroup.id,
            lessonPlanId: monthlyPlan.id,
            billingKind: 'MONTHLY',
            amount: '100.00',
            dueDay: 10,
            startDate: new Date('2026-12-24T00:00:00.000Z'),
            endDate: new Date('2026-12-31T00:00:00.000Z'),
          },
        });

      assert.equal(scheduledEnrollment.status, 'ACTIVE');

      assert.equal(
        scheduledEnrollment.endDate.toISOString(),
        '2026-12-31T00:00:00.000Z'
      );

      const plannedData = {
        arenaId: actor.arenaId,
        clientId: enrollmentSecondClient.id,
        lessonClassId: enrollmentGroup.id,
        lessonPlanId: monthlyPlan.id,
        billingKind: 'MONTHLY',
        amount: '100.00',
        dueDay: 10,
        startDate: new Date('2027-01-01T00:00:00.000Z'),
      };

      const plannedEnrollment =
        await tx.lessonEnrollment.create({
          data: plannedData,
        });

      const canceledEnrollment =
        await tx.lessonEnrollment.update({
          where: {
            arenaId_id: {
              arenaId: actor.arenaId,
              id: plannedEnrollment.id,
            },
          },
          data: {
            status: 'CANCELED',
            canceledAt: new Date('2026-12-24T12:00:00.000Z'),
            version: { increment: 1 },
          },
        });

      assert.equal(canceledEnrollment.status, 'CANCELED');
      assert.ok(canceledEnrollment.canceledAt);

      const replacementEnrollment =
        await tx.lessonEnrollment.create({
          data: plannedData,
        });

      assert.notEqual(
        replacementEnrollment.id,
        plannedEnrollment.id
      );

      // Alterar o plano não modifica o contrato vigente.

      await lessons.updatePlan(db, actor, monthlyPlan.id, {
        ...monthlyInput,
        amount: '170.25',
        dueDay: 20,
        active: true,
        expectedVersion: updatedPlan.version,
      });

      const preservedEnrollment =
        await tx.lessonEnrollment.findUnique({
          where: {
            arenaId_id: {
              arenaId: actor.arenaId,
              id: enrollment.id,
            },
          },
        });

      assert.equal(
        preservedEnrollment.amount.toFixed(2),
        '135.25'
      );

      assert.equal(preservedEnrollment.dueDay, 12);

      // Encerramento preserva histórico e libera nova matrícula.

      await tx.lessonEnrollment.update({
        where: {
          arenaId_id: {
            arenaId: actor.arenaId,
            id: enrollment.id,
          },
        },
        data: {
          status: 'ENDED',
          endDate: new Date('2026-12-31T00:00:00.000Z'),
          version: { increment: 1 },
        },
      });

      const newEnrollment = await tx.lessonEnrollment.create({
        data: {
          arenaId: actor.arenaId,
          clientId: enrollmentClient.id,
          lessonClassId: individual.id,
          lessonPlanId: perClassPlan.id,
          billingKind: 'PER_CLASS',
          amount: '30.00',
          dueDay: null,
          startDate: new Date('2027-01-01T00:00:00.000Z'),
        },
      });

      assert.equal(newEnrollment.status, 'ACTIVE');
      assert.equal(newEnrollment.dueDay, null);
      assert.notEqual(newEnrollment.id, enrollment.id);

      assert.equal(await tx.lessonEnrollment.count({
        where: {
          arenaId: actor.arenaId,
          clientId: enrollmentClient.id,
          lessonClassId: individual.id,
        },
      }), 2);

      // MATRÍCULAS: SERVIÇOS

      const dateParts = Object.fromEntries(
        new Intl.DateTimeFormat('en-CA', {
          timeZone: 'America/Sao_Paulo',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(new Date())
          .map(p => [p.type, p.value])
      );

      const baseDate = new Date(
        `${dateParts.year}-${dateParts.month}-${dateParts.day}T00:00:00.000Z`
      );

      function testDate(offset) {
        return new Date(
          baseDate.getTime() + offset * 86400000
        ).toISOString().slice(0, 10);
      }

      async function makeStudent(name, active = true) {
        return tx.client.create({
          data: {
            arenaId: actor.arenaId,
            name,
            active,
          },
        });
      }

      const studentA = await makeStudent('Aluno serviço A');
      const studentB = await makeStudent('Aluno serviço B');
      const studentC = await makeStudent('Aluno serviço C');
      const inactiveStudent =
        await makeStudent('Aluno inativo', false);

      const serviceIndividual = await lessons.createClass(
        db, actor, {
          name: 'Individual - serviços',
          modality: 'Beach Tennis',
          kind: 'INDIVIDUAL',
        }
      );

      const serviceGroupInput = {
        name: 'Coletiva - serviços',
        modality: 'Beach Tennis',
        kind: 'COLLECTIVE',
        capacity: 3,
      };

      const serviceGroup = await lessons.createClass(
        db, actor, serviceGroupInput
      );

      const enrollmentInput = {
        clientId: studentA.id,
        lessonClassId: serviceIndividual.id,
        lessonPlanId: monthlyPlan.id,
        startDate: testDate(0),
      };

      // Validação da arena e situação dos registros.

      await assert.rejects(
        lessons.createEnrollment(db, actor, {
          ...enrollmentInput,
          clientId: enrollmentForeignClient.id,
        }),
        /Cliente não encontrado/
      );

      await assert.rejects(
        lessons.createEnrollment(db, actor, {
          ...enrollmentInput,
          clientId: inactiveStudent.id,
        }),
        /Cliente inativo/
      );

      await assert.rejects(
        lessons.createEnrollment(db, actor, {
          ...enrollmentInput,
          lessonClassId: enrollmentForeignClass.id,
        }),
        /Turma não encontrada/
      );

      await assert.rejects(
        lessons.createEnrollment(db, actor, {
          ...enrollmentInput,
          lessonClassId: endedClass.id,
        }),
        /Turma inativa/
      );

      await assert.rejects(
        lessons.createEnrollment(db, actor, {
          ...enrollmentInput,
          lessonPlanId: enrollmentForeignPlan.id,
        }),
        /Plano não encontrado/
      );

      // Cobrança e vencimento herdados do plano.

      const studentEnrollment = await lessons.createEnrollment(
        db, actor, enrollmentInput
      );

      assert.equal(studentEnrollment.billingKind, 'MONTHLY');
      assert.equal(studentEnrollment.amount, '170.25');
      assert.equal(studentEnrollment.dueDay, 20);
      assert.equal(studentEnrollment.status, 'ACTIVE');

      // Duplicidade e capacidade individual.

      await assert.rejects(
        lessons.createEnrollment(db, actor, enrollmentInput),
        /Cliente já possui matrícula/
      );

      await assert.rejects(
        lessons.createEnrollment(db, actor, {
          ...enrollmentInput,
          clientId: studentB.id,
        }),
        /Turma sem vagas/
      );

      // Encerramento agendado mantém a vaga reservada.

      const scheduledEnding = await lessons.endEnrollment(
        db, actor, studentEnrollment.id, {
          endDate: testDate(2),
          expectedVersion: studentEnrollment.version,
        }
      );

      assert.equal(scheduledEnding.status, 'ACTIVE');
      assert.equal(scheduledEnding.scheduledEnd, true);
      assert.equal(scheduledEnding.endDate, testDate(2));

      await assert.rejects(
        lessons.createEnrollment(db, actor, {
          ...enrollmentInput,
          clientId: studentB.id,
          startDate: testDate(2),
        }),
        /Turma sem vagas/
      );

      const futureEnrollment = await lessons.createEnrollment(
        db, actor, {
          ...enrollmentInput,
          clientId: studentB.id,
          startDate: testDate(3),
        }
      );

      assert.equal(futureEnrollment.scheduledStart, true);

      // Ampliação do encerramento não pode ocupar vaga reservada.

      await assert.rejects(
        lessons.endEnrollment(
          db, actor, scheduledEnding.id, {
            endDate: testDate(3),
            expectedVersion: scheduledEnding.version,
          }
        ),
        /Turma sem vagas/
      );

      // Encerramento retroativo e versão desatualizada.

      await assert.rejects(
        lessons.endEnrollment(
          db, actor, scheduledEnding.id, {
            endDate: testDate(-1),
            expectedVersion: scheduledEnding.version,
          }
        ),
        /data retroativa/
      );

      await assert.rejects(
        lessons.endEnrollment(
          db, actor, scheduledEnding.id, {
            endDate: testDate(1),
            expectedVersion: studentEnrollment.version,
          }
        ),
        /Registro alterado/
      );

      // Cancelamento antes do início libera a vaga.

      const canceledFuture = await lessons.endEnrollment(
        db, actor, futureEnrollment.id, {
          endDate: testDate(0),
          expectedVersion: futureEnrollment.version,
        }
      );

      assert.equal(canceledFuture.status, 'CANCELED');
      assert.ok(canceledFuture.canceledAt);

      await assert.rejects(
        lessons.endEnrollment(db, actor, canceledFuture.id, {
          endDate: testDate(0),
          expectedVersion: canceledFuture.version,
        }),
        /Matrícula encerrada ou cancelada/
      );

      // Nova matrícula do mesmo aluno após o encerramento.

      const nextEnrollment = await lessons.createEnrollment(
        db, actor, {
          ...enrollmentInput,
          startDate: testDate(3),
        }
      );

      assert.notEqual(nextEnrollment.id, studentEnrollment.id);

      // Planos por aula não admitem vencimento mensal.

      await assert.rejects(
        lessons.createEnrollment(db, actor, {
          ...enrollmentInput,
          lessonClassId: serviceGroup.id,
          lessonPlanId: perClassPlan.id,
          dueDay: 10,
        }),
        /não possui vencimento mensal/
      );

      // Mesmo aluno pode possuir outra turma e valor personalizado.

      const negotiated = await lessons.createEnrollment(
        db, actor, {
          ...enrollmentInput,
          lessonClassId: serviceGroup.id,
          amount: '199.99',
          dueDay: 15,
        }
      );

      assert.equal(negotiated.amount, '199.99');
      assert.equal(negotiated.dueDay, 15);

      const secondStudent = await lessons.createEnrollment(
        db, actor, {
          ...enrollmentInput,
          clientId: studentB.id,
          lessonClassId: serviceGroup.id,
          lessonPlanId: perClassPlan.id,
        }
      );

      assert.equal(secondStudent.billingKind, 'PER_CLASS');
      assert.equal(secondStudent.amount, '30.00');
      assert.equal(secondStudent.dueDay, null);

      await lessons.createEnrollment(db, actor, {
        ...enrollmentInput,
        clientId: studentC.id,
        lessonClassId: serviceGroup.id,
      });

      // Turma ocupada não pode ser inativada ou ter sua capacidade
      // reduzida abaixo da ocupação simultânea.

      await assert.rejects(
        lessons.updateClass(db, actor, serviceGroup.id, {
          ...serviceGroupInput,
          capacity: 2,
          active: true,
          expectedVersion: serviceGroup.version,
        }),
        /Capacidade inferior/
      );

      await assert.rejects(
        lessons.updateClass(db, actor, serviceGroup.id, {
          ...serviceGroupInput,
          active: false,
          expectedVersion: serviceGroup.version,
        }),
        /Turma possui matrículas/
      );

      // Ocupações em períodos distintos não são somadas
      // indevidamente no cálculo das vagas.

      const peakGroup = await lessons.createClass(db, actor, {
        name: 'Turma - ocupação por período',
        modality: 'Beach Tennis',
        kind: 'COLLECTIVE',
        capacity: 2,
      });

      const firstPeriod = await lessons.createEnrollment(
        db, actor, {
          ...enrollmentInput,
          lessonClassId: peakGroup.id,
        }
      );

      await lessons.endEnrollment(db, actor, firstPeriod.id, {
        endDate: testDate(1),
        expectedVersion: firstPeriod.version,
      });

      await lessons.createEnrollment(db, actor, {
        ...enrollmentInput,
        clientId: studentB.id,
        lessonClassId: peakGroup.id,
        startDate: testDate(2),
      });

      const overlappingDifferentPeriods =
        await lessons.createEnrollment(db, actor, {
          ...enrollmentInput,
          clientId: studentC.id,
          lessonClassId: peakGroup.id,
        });

      assert.ok(overlappingDifferentPeriods.id);

      // Consulta, filtros e isolamento.

      const canceledResults = await lessons.listEnrollments(
        db, actor, {
          clientId: studentB.id,
          status: 'CANCELED',
        }
      );

      assert.equal(canceledResults.enrollments.length, 1);

      assert.equal(
        canceledResults.enrollments[0].id,
        canceledFuture.id
      );

      const activeResults = await lessons.listEnrollments(
        db, actor, {
          lessonClassId: serviceIndividual.id,
          status: 'ACTIVE',
        }
      );

      assert.equal(activeResults.enrollments.length, 2);

      assert.equal(
        (await lessons.listEnrollments(db, other))
          .enrollments.length,
        0
      );

      await assert.rejects(
        lessons.getEnrollment(db, other, studentEnrollment.id),
        /Matrícula não encontrada/
      );

      await lessons.listEnrollments(db, restricted);

      await assert.rejects(
        lessons.createEnrollment(
          db, restricted, enrollmentInput
        ),
        /Acesso negado/
      );

      assert.ok(await tx.auditEvent.count({
        where: {
          arenaId: actor.arenaId,
          entity: 'LessonEnrollment',
          action: 'CREATE',
        },
      }) > 0);

      assert.equal(await tx.auditEvent.count({
        where: {
          arenaId: actor.arenaId,
          entity: 'LessonEnrollment',
          entityId: canceledFuture.id,
          action: 'CANCEL',
        },
      }), 1);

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
