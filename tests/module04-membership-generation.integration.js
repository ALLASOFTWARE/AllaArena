import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';

import * as association from '../src/services/associacaoService.js';

import {
  generateMembership,
} from '../src/services/geracaoMensalidadeService.js';

import {
  getCharge,
  listCharges,
} from '../src/services/cobrancaService.js';

import {
  createCashRegister,
  openCashSession,
} from '../src/services/caixaService.js';

import {
  receivePayment,
} from '../src/services/pagamentoService.js';

import {
  requireFiadoCapacity,
} from '../src/services/fiadoService.js';

import {
  todayBrazil,
} from '../src/utils/mensalidade.js';

const rollback = new Error('Rollback sintético');

test('mensalidades: geração, idempotência, recebimentos, vigência e isolamento', async () => {
  assert.equal(process.env.NODE_ENV, 'test');

  const config = loadConfig();
  const database = createDatabase(config.databaseUrl);

  try {
    const [destination] = await database.$queryRaw`
      SELECT
        current_database() AS db,
        current_user AS username,
        host(inet_server_addr()) AS address
    `;

    assert.equal(destination.db, 'alla_arena_test');
    assert.equal(destination.username, 'arena_test');
    assert.equal(destination.address, '127.0.0.1');

    await assert.rejects(
      database.$transaction(async tx => {
        const db = new Proxy(tx, {
          get(target, key) {
            if (key === '$transaction') {
              return fn => fn(tx);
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
            name: 'Teste mensalidades',
            email: `${suffix}@example.invalid`,
            passwordHash: 'sintetico',
          },
        });

        const saasPlan = await createPlan(db, platform.id, {
          name: `Plano ${suffix}`,
          amount: '100.00',
          trialDays: 0,
          toleranceDays: 0,
          userLimit: 10,
          courtLimit: 5,
        });

        async function makeArena(letter) {
          const result = await createArena(db, platform.id, {
            name: `Arena ${letter}`,
            slug: `membership-${letter}-${suffix}`,
            ownerName: 'Proprietário',
            ownerEmail: `${letter}-${suffix}@example.invalid`,
            ownerPassword: 'Senha sintética exclusiva de teste',
          });

          await assignSubscription(
            db,
            platform.id,
            result.arena.id,
            {
              versionId: saasPlan.versions[0].id,
              status: 'ACTIVE',
            }
          );

          return {
            arenaId: result.arena.id,
            userId: result.owner.id,
          };
        }

        const actor = await makeArena('a');
        const other = await makeArena('b');

        const client = await tx.client.create({
          data: {
            arenaId: actor.arenaId,
            name: 'Associado',
            creditLimit: '10.00',
          },
        });

        const plan = await association.createPlan(db, actor, {
          name: 'Plano mensal',
          amount: '60.00',
          dueDay: 10,
        });

        const group = await association.createGroup(db, actor, {
          name: 'Grupo A',
          planId: plan.id,
          schedules: [{
            weekDay: 1,
            startMinute: 1080,
            endMinute: 1200,
          }],
        });

        const today = todayBrazil();

        const previousMonth = new Date(today);
        previousMonth.setUTCDate(1);
        previousMonth.setUTCMonth(
          previousMonth.getUTCMonth() - 1
        );

        const member = await association.createMember(
          db,
          actor,
          {
            clientId: client.id,
            groupId: group.id,
            startsOn: previousMonth.toISOString().slice(0, 10),
            firstMonthAmount: '30.00',
          }
        );

        // Impede geração usando outra arena.

        assert.equal(
          await generateMembership(db, other.arenaId, member.id),
          0
        );

        // As duas competências são geradas na adesão.

        assert.equal(
          await tx.charge.count({
            where: {
              arenaId: actor.arenaId,
              clientId: client.id,
              category: 'MEMBERSHIP',
            },
          }),
          2
        );

        // A rotina automática não gera novas cobranças.

        assert.equal(
          await generateMembership(db, actor.arenaId, member.id),
          0
        );

        // Não duplica mensalidades.

        assert.equal(
          await generateMembership(db, actor.arenaId, member.id),
          0
        );

        const charges = await tx.charge.findMany({
          where: {
            arenaId: actor.arenaId,
            clientId: client.id,
            category: 'MEMBERSHIP',
          },
          orderBy: {
            competenceDate: 'asc',
          },
        });

        assert.equal(charges.length, 2);
        assert.equal(charges[0].amount.toFixed(2), '30.00');
        assert.equal(charges[1].amount.toFixed(2), '60.00');

        assert.equal(
          await tx.auditEvent.count({
            where: {
              arenaId: actor.arenaId,
              systemActor: 'MEMBERSHIP_RECURRENCE',
              entity: 'Charge',
            },
          }),
          2
        );

        // Mensalidades aparecem em contas a receber.

        const listed = await listCharges(db, actor, {
          category: 'MEMBERSHIP',
          clientId: client.id,
        });

        assert.equal(listed.charges.length, 2);

        // Mensalidade não consome o limite de fiado.

        await requireFiadoCapacity(tx, {
          arenaId: actor.arenaId,
          clientId: client.id,
          amount: '10.00',
        });

        // Recebimento pelo caixa existente.

        const register = await createCashRegister(db, actor, {
          name: 'Caixa mensalidades',
        });

        const session = await openCashSession(db, actor, {
          cashRegisterId: register.id,
          openingAmount: '0.00',
          openingKey: randomUUID(),
        });

        async function pay(amount) {
          return receivePayment(db, actor, {
            sessionId: session.id,
            method: 'PIX',
            amount,
            tenderedAmount: amount,
            changeAmount: '0.00',
            operationKey: randomUUID(),
            allocations: [{
              chargeId: charges[0].id,
              amount,
            }],
          });
        }

        await pay('10.00');

        const partial = await getCharge(
          db,
          actor,
          charges[0].id
        );

        assert.equal(partial.paidAmount, '10.00');
        assert.equal(partial.outstandingAmount, '20.00');

        await pay('20.00');

        const paid = await getCharge(
          db,
          actor,
          charges[0].id
        );

        assert.equal(paid.paidAmount, '30.00');
        assert.equal(paid.outstandingAmount, '0.00');
        assert.equal(paid.financialStatus, 'PAID');

        // A mensalidade paga não é recriada.

        assert.equal(
          await generateMembership(db, actor.arenaId, member.id),
          0
        );

        // Simula um vínculo encerrado no mês anterior.

        const formerClient = await tx.client.create({
          data: {
            arenaId: actor.arenaId,
            name: 'Ex-associado',
          },
        });

        const formerMember = await tx.associationMember.create({
          data: {
            arenaId: actor.arenaId,
            clientId: formerClient.id,
            groupId: group.id,
            planId: plan.id,
            startsOn: previousMonth,
            endsOn: previousMonth,
            monthlyAmount: '60.00',
            dueDay: 10,
          },
        });

        assert.equal(
          await generateMembership(
            db,
            actor.arenaId,
            formerMember.id
          ),
          1
        );

        assert.equal(
          await generateMembership(
            db,
            actor.arenaId,
            formerMember.id
          ),
          0
        );

        // Alteração das condições sem modificar valores antigos.

        const updated = await association.updateMember(
          db, actor, member.id, {
            expectedUpdatedAt: member.updatedAt.toISOString(),
            monthlyAmount: '75.00',
            dueDay: 20,
          }
        );

        assert.equal(updated.monthlyAmount, '75.00');
        assert.equal(updated.dueDay, 20);

        assert.equal(
          (await getCharge(db, actor, charges[0].id)).amount,
          '30.00'
        );

        assert.equal(
          (await getCharge(db, actor, charges[1].id)).amount,
          '60.00'
        );

        // Mensalidade recebida não pode ser cancelada.

        await assert.rejects(
          association.cancelMembershipCharge(
            db, actor, member.id, charges[0].id, {
              expectedVersion: charges[0].version,
              cancelKey: randomUUID(),
            }
          ),
          /recebimentos/
        );

        // Cancelamento sem justificativa.

        const cancellation = {
          expectedVersion: charges[1].version,
          cancelKey: randomUUID(),
        };

        const canceled = await association.cancelMembershipCharge(
          db, actor, member.id, charges[1].id, cancellation
        );

        assert.equal(canceled.status, 'CANCELED');
        assert.equal(canceled.outstandingAmount, '0.00');

        const replay = await association.cancelMembershipCharge(
          db, actor, member.id, charges[1].id, cancellation
        );

        assert.equal(replay.id, canceled.id);

        assert.equal(
          await generateMembership(db, actor.arenaId, member.id),
          0
        );

        const memberCharges = await association.listMemberCharges(
          db, actor, member.id
        );

        assert.equal(memberCharges.charges.length, 2);

        // Encerramento sem excluir histórico.

        const ended = await association.endMember(
          db, actor, member.id, {
            expectedUpdatedAt: updated.updatedAt.toISOString(),
          }
        );

        assert.equal(
          ended.endsOn.toISOString().slice(0, 10),
          today.toISOString().slice(0, 10)
        );

        // Adesão futura cancelada não gera mensalidade.

        const futureClient = await tx.client.create({
          data: {
            arenaId: actor.arenaId,
            name: 'Adesão futura',
          },
        });

        const tomorrow = new Date(today);
        tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);

        const futureInput = {
          clientId: futureClient.id,
          groupId: group.id,
          startsOn: tomorrow.toISOString().slice(0, 10),
        };

        const scheduled = await association.createMember(
          db, actor, futureInput
        );

        assert.equal(
          await tx.charge.count({
            where: {
              arenaId: actor.arenaId,
              clientId: futureClient.id,
              category: 'MEMBERSHIP',
            },
          }),
          0
        );

        const withdrawn = await association.endMember(
          db, actor, scheduled.id, {
            expectedUpdatedAt: scheduled.updatedAt.toISOString(),
          }
        );

        assert.equal(withdrawn.canceledBeforeStart, true);
        assert.equal(withdrawn.status, 'ENDED');

        assert.equal(
          await generateMembership(db, actor.arenaId, scheduled.id),
          0
        );

        // Permite uma nova adesão na mesma data.

        const replacement = await association.createMember(
          db, actor, futureInput
        );

        assert.notEqual(replacement.id, scheduled.id);

        // Valida as constraints do PostgreSQL.

        await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;

        throw rollback;
      }, {
        isolationLevel: 'ReadCommitted',
        timeout: 60000,
      }),
      error => error === rollback
    );
  } finally {
    await database.$disconnect();
  }
});
