import * as agenda from '../src/services/agendaService.js';
import { todayBrazil } from '../src/utils/mensalidade.js';
import { addDays, civilDate } from '../src/utils/agenda.js';
import { createCashRegister, openCashSession } from '../src/services/caixaService.js';
import { receivePayment } from '../src/services/pagamentoService.js';
import { reversePayment } from '../src/services/estornoService.js';
import { getCharge } from '../src/services/cobrancaService.js';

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

test('reservas: cobrança, recebimento, fiado e cancelamento', async () => {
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


      const court = await service.createCourt(db, actor, {
        name: 'Quadra 1',
        modalities: ['Beach Tennis'],
        hourlyRate: '60.50',
      });

      const client = await tx.client.create({
        data: {
          arenaId: actor.arenaId,
          name: 'Cliente sintético',
          creditLimit: '20.00',
        },
      });

      const date = civilDate(addDays(todayBrazil(), 1));

      const input = {
        courtId: court.id,
        clientId: client.id,
        date,
        startMinute: 1080,
        endMinute: 1140,
        operationKey: randomUUID(),
      };

      const [reservation] = await agenda.createReservation(
        db, actor, input
      );

      const billing = {
        expectedVersion: reservation.version,
        fiado: true,
        payment: {
          method: 'PIX',
          amount: '45.50',
        },
      };

      await assert.rejects(
        agenda.billReservation(db, actor, reservation.id, {
          expectedVersion: reservation.version,
          fiado: true,
        }),
        /Limite de fiado/
      );

      await assert.rejects(
        agenda.billReservation(db, actor, reservation.id, billing),
        /Abra um caixa/
      );

      const register = await createCashRegister(db, actor, {
        name: 'Caixa',
      });

      const session = await openCashSession(db, actor, {
        cashRegisterId: register.id,
        openingAmount: '0.00',
        openingKey: randomUUID(),
      });

      const billed = await agenda.billReservation(
        db, actor, reservation.id, billing
      );

      assert.equal(billed.charge.category, 'COURT_RENTAL');
      assert.equal(billed.charge.amount, '60.50');
      assert.equal(billed.charge.paidAmount, '45.50');
      assert.equal(billed.charge.outstandingAmount, '15.00');

      const replay = await agenda.billReservation(
        db, actor, reservation.id, billing
      );

      assert.equal(replay.charge.id, billed.charge.id);

      const firstPayment = await tx.payment.findFirstOrThrow({
        where: {
          arenaId: actor.arenaId,
          allocations: {
            some: { chargeId: billed.charge.id },
          },
        },
      });

      await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
      await tx.$executeRaw`SET CONSTRAINTS ALL DEFERRED`;

      const secondPayment = await receivePayment(db, actor, {
        sessionId: session.id,
        method: 'PIX',
        amount: '15.00',
        tenderedAmount: '15.00',
        changeAmount: '0.00',
        operationKey: randomUUID(),
        allocations: [{
          chargeId: billed.charge.id,
          amount: '15.00',
        }],
      });

      assert.equal(
        (await getCharge(db, actor, billed.charge.id)).financialStatus,
        'PAID'
      );

      await assert.rejects(
        agenda.moveReservation(db, actor, reservation.id, {
          courtId: court.id,
          date,
          startMinute: 1200,
          endMinute: 1260,
          expectedVersion: billed.version,
        }),
        /Reserva com cobrança/
      );

      await tx.$executeRawUnsafe('SAVEPOINT paid_reservation');

      try {
        await assert.rejects(
          agenda.cancelReservation(db, actor, reservation.id, {
            expectedVersion: billed.version,
          }),
          /Estorne os recebimentos/
        );
      } finally {
        await tx.$executeRawUnsafe(
          'ROLLBACK TO SAVEPOINT paid_reservation'
        );
        await tx.$executeRawUnsafe(
          'RELEASE SAVEPOINT paid_reservation'
        );
      }

      const calendar = await agenda.listAgenda(db, actor, {
        from: date,
        to: date,
      });

      const event = calendar.events.find(e => e.id === reservation.id);

      assert.equal(event.billing.financialStatus, 'PAID');

      await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
      await tx.$executeRaw`SET CONSTRAINTS ALL DEFERRED`;

      for (const [payment, amount] of [
        [firstPayment, '45.50'],
        [secondPayment, '15.00'],
      ]) {
        await reversePayment(db, actor, payment.id, {
          sessionId: session.id,
          operationKey: randomUUID(),
          allocations: [{
            chargeId: billed.charge.id,
            amount,
          }],
        });
      }

      assert.equal(
        (await getCharge(db, actor, billed.charge.id)).paidAmount,
        '0.00'
      );

      await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
      await tx.$executeRaw`SET CONSTRAINTS ALL DEFERRED`;

      const canceled = await agenda.cancelReservation(
        db, actor, reservation.id, {
          expectedVersion: billed.version,
        }
      );

      assert.equal(canceled.status, 'CANCELED');

      const canceledCharge = await getCharge(
        db, actor, billed.charge.id
      );

      assert.equal(canceledCharge.financialStatus, 'CANCELED');
      assert.equal(canceledCharge.outstandingAmount, '0.00');

      const [replacement] = await agenda.createReservation(
        db, actor, {
          ...input,
          operationKey: randomUUID(),
        }
      );

      assert.notEqual(replacement.id, reservation.id);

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
