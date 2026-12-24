import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';

import * as lessons from '../src/services/aulaService.js';
import * as teachers from '../src/services/professorService.js';
import * as courts from '../src/services/quadraService.js';
import * as agenda from '../src/services/agendaService.js';
import * as associations from '../src/services/associacaoService.js';

import { todayBrazil } from '../src/utils/mensalidade.js';
import { addDays, civilDate } from '../src/utils/agenda.js';

test('horários de aula: quadras, professores, conflitos e liberações', async () => {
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
          name: 'Teste horários',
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

      async function makeArena(letter) {
        const result = await createArena(db, platform.id, {
          name: 'Arena ' + letter,
          slug: 'schedule-' + letter + '-' + suffix,
          ownerName: 'Proprietário',
          ownerEmail: letter + suffix + '@example.invalid',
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

      const courtInput = name => ({
        name,
        modalities: ['Beach Tennis'],
        hourlyRate: '100.00',
      });

      const court1 = await courts.createCourt(
        db, actor, courtInput('Quadra 1')
      );

      const court2 = await courts.createCourt(
        db, actor, courtInput('Quadra 2')
      );

      const court3 = await courts.createCourt(
        db, actor, courtInput('Quadra 3')
      );

      const foreignCourt = await courts.createCourt(
        db, other, courtInput('Quadra externa')
      );

      const teacher1 = await teachers.createTeacher(
        db, actor, { name: 'Professor 1' }
      );

      const teacher2 = await teachers.createTeacher(
        db, actor, { name: 'Professor 2' }
      );

      const classInput = (name, teacherId) => ({
        name,
        teacherId,
        modality: 'Beach Tennis',
        kind: 'COLLECTIVE',
        capacity: 6,
      });

      const classA = await lessons.createClass(
        db, actor, classInput('Turma A', teacher1.id)
      );

      const classB = await lessons.createClass(
        db, actor, classInput('Turma B', teacher1.id)
      );

      const classC = await lessons.createClass(
        db, actor, classInput('Turma C', teacher2.id)
      );

      const date = addDays(todayBrazil(), 7);
      const day = civilDate(date);
      const nextWeek = civilDate(addDays(date, 7));

      const base = {
        courtId: court1.id,
        weekDay: date.getUTCDay(),
        startMinute: 1020,
        endMinute: 1080,
        startsOn: day,
      };

      const schedule = await lessons.createLessonSchedule(
        db, actor, classA.id, base
      );

      // Consulta isolada por turma e arena.

      const listing = await lessons.listLessonSchedules(
        db, actor, classA.id
      );

      assert.equal(listing.schedules.length, 1);
      assert.equal(listing.schedules[0].id, schedule.id);

      await assert.rejects(
        lessons.listLessonSchedules(db, other, classA.id),
        /Turma não encontrada/
      );

      await assert.rejects(
        lessons.createLessonSchedule(db, actor, classA.id, {
          ...base,
          courtId: foreignCourt.id,
        }),
        /Quadra não encontrada/
      );

      // Mesma turma em dois horários sobrepostos.

      await assert.rejects(
        lessons.createLessonSchedule(db, actor, classA.id, {
          ...base,
          courtId: court2.id,
        }),
        /horários sobrepostos/
      );

      // Mesmo professor, mesmo horário, quadras diferentes.

      await assert.rejects(
        lessons.createLessonSchedule(db, actor, classB.id, {
          ...base,
          courtId: court2.id,
        }),
        /Professor possui outra turma/
      );

      // Professores diferentes disputando a mesma quadra.

      await assert.rejects(
        lessons.createLessonSchedule(
          db, actor, classC.id, base
        ),
        /Quadra ocupada/
      );

      // Horários consecutivos são permitidos.

      const adjacent = await lessons.createLessonSchedule(
        db, actor, classB.id, {
          ...base,
          startMinute: 1080,
          endMinute: 1140,
        }
      );

      assert.equal(adjacent.startMinute, 1080);

      const book = (courtId, bookingDay) =>
        agenda.createReservation(db, actor, {
          courtId,
          date: bookingDay,
          startMinute: 1020,
          endMinute: 1080,
          name: 'Reserva sintética',
          operationKey: randomUUID(),
        });

      // Reserva não pode ocupar uma aula.

      await assert.rejects(
        book(court1.id, day),
        /Horário ocupado por aula/
      );

      // Aula não pode ocupar uma reserva existente.

      await book(court2.id, day);

      await assert.rejects(
        lessons.createLessonSchedule(db, actor, classC.id, {
          ...base,
          courtId: court2.id,
        }),
        /Conflito com reserva/
      );

      // Troca de professor também verifica conflitos.

      await lessons.createLessonSchedule(
        db, actor, classC.id, {
          ...base,
          courtId: court2.id,
          startMinute: 1080,
          endMinute: 1140,
        }
      );

      await assert.rejects(
        lessons.updateClass(db, actor, classC.id, {
          ...classInput(classC.name, teacher1.id),
          active: true,
          expectedVersion: classC.version,
        }),
        /Professor possui outra turma/
      );

      // Conflitos entre aulas e associações.

      const associationPlan = await associations.createPlan(
        db, actor, {
          name: 'Plano associação',
          amount: '60.00',
          dueDay: 10,
        }
      );

      const group = await associations.createGroup(
        db, actor, {
          name: 'Grupo de teste',
          planId: associationPlan.id,
          schedules: [{
            weekDay: base.weekDay,
            startMinute: base.startMinute,
            endMinute: base.endMinute,
          }],
        }
      );

      await assert.rejects(
        agenda.linkGroup(db, actor, group.id, {
          courtId: court1.id,
          expectedUpdatedAt: new Date(group.updatedAt).toISOString(),
        }),
        /Conflito com horário recorrente de aula/
      );

      await agenda.linkGroup(db, actor, group.id, {
        courtId: court3.id,
        expectedUpdatedAt: new Date(group.updatedAt).toISOString(),
      });

      await assert.rejects(
        lessons.createLessonSchedule(db, actor, classC.id, {
          ...base,
          courtId: court3.id,
        }),
        /Conflito com horário de associação/
      );

      // Aula aparece na agenda.

      let calendar = await agenda.listAgenda(db, actor, {
        from: day,
        to: day,
      });

      assert.ok(calendar.events.some(event =>
        event.kind === 'LESSON' &&
        event.scheduleId === schedule.id &&
        !event.released
      ));

      // Cancelar uma ocorrência libera apenas aquele dia.

      await lessons.releaseLessonOccurrence(
        db, actor, classA.id, schedule.id, {
          date: day,
          released: true,
        }
      );

      calendar = await agenda.listAgenda(db, actor, {
        from: day,
        to: nextWeek,
      });

      assert.equal(
        calendar.events.find(event =>
          event.scheduleId === schedule.id && event.date === day
        ).released,
        true
      );

      assert.equal(
        calendar.events.find(event =>
          event.scheduleId === schedule.id && event.date === nextWeek
        ).released,
        false
      );

      const [booking] = await book(court1.id, day);

      await assert.rejects(
        lessons.releaseLessonOccurrence(
          db, actor, classA.id, schedule.id, {
            date: day,
            released: false,
          }
        ),
        /reserva/i
      );

      // Cancelar a reserva permite restaurar a aula.

      await agenda.cancelReservation(db, actor, booking.id, {
        expectedVersion: booking.version,
        reason: 'Teste de restauração',
      });

      await lessons.releaseLessonOccurrence(
        db, actor, classA.id, schedule.id, {
          date: day,
          released: false,
        }
      );

      await assert.rejects(
        book(court1.id, day),
        /Horário ocupado por aula/
      );

      await assert.rejects(
        book(court1.id, nextWeek),
        /Horário ocupado por aula/
      );

      // Proteção da turma e da quadra.

      await assert.rejects(
        lessons.updateClass(db, actor, classA.id, {
          ...classInput(classA.name, teacher1.id),
          active: false,
          expectedVersion: classA.version,
        }),
        /Turma possui horários/
      );

      await assert.rejects(
        courts.updateCourt(db, actor, court1.id, {
          ...courtInput(court1.name),
          active: false,
          expectedUpdatedAt: new Date(court1.updatedAt).toISOString(),
        }),
        /quadra possui horários/i
      );

      // Encerramento mantém a última data inclusiva.

      await lessons.endLessonSchedule(
        db, actor, classA.id, schedule.id, {
          endsOn: day,
          expectedVersion: schedule.version,
        }
      );

      calendar = await agenda.listAgenda(db, actor, {
        from: day,
        to: nextWeek,
      });

      assert.ok(calendar.events.some(event =>
        event.scheduleId === schedule.id &&
        event.date === day
      ));

      assert.ok(!calendar.events.some(event =>
        event.scheduleId === schedule.id &&
        event.date === nextWeek
      ));

      await book(court1.id, nextWeek);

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
