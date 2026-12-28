import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';

import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';

import {
  createCashRegister,
  openCashSession,
} from '../src/services/caixaService.js';

import { reversePayment } from '../src/services/estornoService.js';

import {
  getCourtReport,
  mergeIntervals,
} from '../src/services/relatorioQuadrasService.js';

import { getFinancialReport } from '../src/services/relatorioFinanceiroService.js';
import { todayBrazil } from '../src/utils/mensalidade.js';
import { addDays, civilDate } from '../src/utils/agenda.js';

import * as agenda from '../src/services/agendaService.js';
import * as associations from '../src/services/associacaoService.js';

const rollback = new Error('Rollback sintético de relatório de quadras');

test('união de intervalos não duplica minutos sobrepostos', () => {
  assert.deepEqual(
    mergeIntervals([
      { startMinute: 480, endMinute: 540 },
      { startMinute: 510, endMinute: 600 },
      { startMinute: 600, endMinute: 660 },
      { startMinute: 720, endMinute: 780 },
    ]),
    [
      { startMinute: 480, endMinute: 660 },
      { startMinute: 720, endMinute: 780 },
    ]
  );
});

test('relatório de quadras: agenda, recorrências, liberações, aluguel e isolamento', async () => {
  assert.equal(process.env.NODE_ENV, 'test');

  const database = createDatabase(
    loadConfig().databaseUrl
  );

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
          name: 'Teste relatório de quadras',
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

      async function makeArena(n) {
        const result = await createArena(db, platform.id, {
          name: `Arena ${n}`,
          slug: `court-report-${n}-${suffix}`,
          ownerName: 'Proprietário',
          ownerEmail: `${n}-${suffix}@example.invalid`,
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

      const actor = await makeArena('principal');
      const other = await makeArena('externa');

      const today = todayBrazil();
      const tomorrow = addDays(today, 1);
      const nextWeek = addDays(tomorrow, 7);
      const yesterday = addDays(today, -1);

      const period = {
        from: civilDate(yesterday),
        to: civilDate(nextWeek),
      };

      const weekDay = tomorrow.getUTCDay();

      async function makeCourt(owner, name, rate) {
        return tx.court.create({
          data: {
            arenaId: owner.arenaId,
            name,
            modalities: ['Beach Tennis'],
            hourlyRate: rate,
          },
        });
      }

      const courtA = await makeCourt(
        actor, 'Quadra A', '60.00'
      );

      const courtB = await makeCourt(
        actor, 'Quadra B', '80.00'
      );

      const outsideCourt = await makeCourt(
        other, 'Quadra externa', '100.00'
      );

      const client = await tx.client.create({
        data: {
          arenaId: actor.arenaId,
          name: 'Cliente aluguel',
          creditLimit: '1000.00',
        },
      });

      // Associação semanal: duas horas.

      const associationPlan = await associations.createPlan(
        db, actor, {
          name: 'Plano mensal',
          amount: '60.00',
          dueDay: 10,
        }
      );

      const group = await associations.createGroup(db, actor, {
        name: 'Grupo recorrente',
        planId: associationPlan.id,
        schedules: [{
          weekDay,
          startMinute: 1080,
          endMinute: 1200,
        }],
      });

      await agenda.linkGroup(db, actor, group.id, {
        courtId: courtA.id,

        expectedUpdatedAt:
          new Date(group.updatedAt).toISOString(),
      });

      // Libera a segunda ocorrência da associação.

      await agenda.releaseOccurrence(db, actor, group.id, {
        date: civilDate(nextWeek),
        startMinute: 1080,
        endMinute: 1200,
        released: true,
      });

      // Turma de aula recorrente.
      // Fixture sintética para testar a leitura do relatório.

      const lesson = await tx.lessonClass.create({
        data: {
          arenaId: actor.arenaId,
          name: 'Turma sintética',
          modality: 'Beach Tennis',
          kind: 'COLLECTIVE',
          capacity: 6,
        },
      });

      const lessonSchedule = await tx.lessonSchedule.create({
        data: {
          arenaId: actor.arenaId,
          lessonClassId: lesson.id,
          courtId: courtA.id,
          weekDay,
          startMinute: 1200,
          endMinute: 1260,
          startsOn: tomorrow,
          endsOn: nextWeek,
        },
      });

      // Libera a primeira ocorrência da aula.

      await tx.lessonOccurrenceRelease.create({
        data: {
          arenaId: actor.arenaId,
          scheduleId: lessonSchedule.id,
          date: tomorrow,
          released: true,
          updatedById: actor.userId,
        },
      });

      async function book(
        owner,
        court,
        date,
        startMinute,
        endMinute,
        clientId = null
      ) {
        const rows = await agenda.createReservation(db, owner, {
          courtId: court.id,
          clientId,
          name: 'Reserva sintética',
          date: civilDate(date),
          startMinute,
          endMinute,
          weeks: 1,
          operationKey: randomUUID(),
        });

        return rows[0];
      }

      // Quadra A: 90 minutos, R$ 90,00.

      const first = await book(
        actor, courtA, tomorrow, 510, 600, client.id
      );

      assert.equal(first.amount, '90.00');

      // Quadra B: 60 minutos, R$ 80,00.

      await book(
        actor, courtB, tomorrow, 480, 540
      );

      // Reserva cancelada: não soma ocupação.

      const canceled = await book(
        actor, courtA, tomorrow, 600, 660
      );

      await agenda.cancelReservation(
        db, actor, canceled.id, {
          expectedVersion: canceled.version,
        }
      );

      // A liberação da associação permite nova reserva.
      // 120 minutos, R$ 120,00.

      await book(
        actor, courtA, nextWeek, 1080, 1200
      );

      // Outra arena não interfere no resultado.

      await book(
        other, outsideCourt, tomorrow, 480, 540
      );

      // Cobrança de R$ 90,00 com pagamento de R$ 40,00
      // e estorno de R$ 10,00.

      const register = await createCashRegister(db, actor, {
        name: 'Caixa relatório',
      });

      const session = await openCashSession(db, actor, {
        cashRegisterId: register.id,
        openingAmount: '0.00',
        openingKey: randomUUID(),
      });

      const billed = await agenda.billReservation(
        db, actor, first.id, {
          expectedVersion: first.version,
          fiado: true,

          payment: {
            method: 'PIX',
            amount: '40.00',
          },
        }
      );

      const allocation = await tx.paymentAllocation.findFirstOrThrow({
        where: {
          arenaId: actor.arenaId,
          chargeId: billed.charge.id,
        },
      });

      await reversePayment(
        db, actor, allocation.paymentId, {
          sessionId: session.id,
          operationKey: randomUUID(),
          reason: 'Estorno sintético',

          allocations: [{
            chargeId: billed.charge.id,
            amount: '10.00',
          }],
        }
      );

      const report = await getCourtReport(db, actor, period);

      // 270 minutos de reservas.
      // 120 minutos de associação.
      // 60 minutos de aula.
      // Total: 450 minutos = 7h30min.

      assert.equal(
        report.schedule.totals.reservationMinutes,
        270
      );

      assert.equal(
        report.schedule.totals.associationMinutes,
        120
      );

      assert.equal(
        report.schedule.totals.lessonMinutes,
        60
      );

      assert.equal(
        report.schedule.totals.scheduledMinutes,
        450
      );

      assert.equal(
        report.schedule.totals.overlapMinutes,
        0
      );

      assert.equal(report.reservations.activeCount, 3);
      assert.equal(report.reservations.canceledCount, 1);
      assert.equal(report.reservations.scheduledAmount, '290.00');

      // Agrupamento por quadra.

      const a = report.schedule.byCourt.find(
        row => row.courtId === courtA.id
      );

      const b = report.schedule.byCourt.find(
        row => row.courtId === courtB.id
      );

      assert.equal(a.scheduledMinutes, 390);
      assert.equal(b.scheduledMinutes, 60);

      // Agrupamento por faixa horária.

      assert.equal(
        report.schedule.hourly.find(row => row.hour === 8)
          .scheduledMinutes,
        90
      );

      assert.equal(
        report.schedule.hourly.find(row => row.hour === 9)
          .scheduledMinutes,
        60
      );

      assert.equal(
        report.schedule.hourly.find(row => row.hour === 18)
          .scheduledMinutes,
        120
      );

      // Cobertura histórica explicitamente limitada.

      const past = report.schedule.daily.find(row =>
        row.date === civilDate(yesterday)
      );

      assert.equal(past.recurringIncluded, false);
      assert.equal(past.associationMinutes, null);
      assert.equal(past.lessonMinutes, null);

      assert.equal(
        report.coverage.historicalRecurringAvailable,
        false
      );

      assert.equal(report.coverage.occupancyRate, null);

      // Financeiro: valor agendado, cobrado e recebido
      // são indicadores diferentes.

      assert.equal(report.billing.billedAmount, '90.00');
      assert.equal(report.billing.outstandingAmount, '60.00');

      assert.equal(report.receipts.grossAmount, '40.00');
      assert.equal(report.receipts.reversedAmount, '10.00');
      assert.equal(report.receipts.netAmount, '30.00');

      // O recebimento ocorreu hoje, embora a reserva
      // esteja agendada para amanhã.

      const current = await getCourtReport(db, actor, {
        from: civilDate(today),
        to: civilDate(today),
      });

      assert.equal(
        current.reservations.scheduledAmount,
        '0.00'
      );

      assert.equal(current.billing.billedAmount, '0.00');
      assert.equal(current.receipts.netAmount, '30.00');

      const financial = await getFinancialReport(db, actor, {
        from: civilDate(today),
        to: civilDate(today),
      });

      assert.equal(
        financial.receipts.byCategory.find(row =>
          row.category === 'COURT_RENTAL'
        ).netAmount,
        '30.00'
      );

      // Filtro por quadra.

      const filtered = await getCourtReport(db, actor, {
        ...period,
        courtId: courtB.id,
      });

      assert.equal(filtered.schedule.totals.scheduledMinutes, 60);
      assert.equal(filtered.reservations.scheduledAmount, '80.00');
      assert.equal(filtered.receipts.netAmount, '0.00');

      // Isolamento entre arenas.

      const outside = await getCourtReport(db, other, period);

      assert.equal(outside.reservations.activeCount, 1);
      assert.equal(outside.reservations.scheduledAmount, '100.00');
      assert.equal(outside.schedule.totals.scheduledMinutes, 60);

      await assert.rejects(
        getCourtReport(db, actor, {
          ...period,
          courtId: outsideCourt.id,
        }),
        /Quadra não encontrada/
      );

      // Usuário financeiro sem acesso às seções monetárias.

      async function limitedUser(kind) {
        const role = await tx.role.findUniqueOrThrow({
          where: {
            arenaId_kind: {
              arenaId: actor.arenaId,
              kind,
            },
          },
        });

        await tx.rolePermission.createMany({
          data: [
            'courts.read',
            'reservations.read',
          ].map(permission => ({
            arenaId: actor.arenaId,
            roleId: role.id,
            permission,
          })),
        });

        const user = await tx.user.create({
          data: {
            arenaId: actor.arenaId,
            roleId: role.id,
            name: kind,
            email: `${kind}-${suffix}@example.invalid`,
            passwordHash: 'sintetico',
          },
        });

        return {
          arenaId: actor.arenaId,
          userId: user.id,
        };
      }

      const finance = await limitedUser('FINANCE');

      const restricted = await getCourtReport(
        db, finance, period
      );

      assert.equal(
        restricted.schedule.totals.scheduledMinutes,
        450
      );

      assert.equal(restricted.billing, undefined);
      assert.equal(restricted.receipts, undefined);

      const waiter = await limitedUser('WAITER');

      await assert.rejects(
        getCourtReport(db, waiter, period),
        /Acesso negado/
      );

      await tx.$executeRawUnsafe(
        'SET CONSTRAINTS ALL IMMEDIATE'
      );

      throw rollback;

    }, {
      isolationLevel: 'ReadCommitted',
      timeout: 90000,
    }), error => error === rollback);

  } finally {
    await database.$disconnect();
  }
});
