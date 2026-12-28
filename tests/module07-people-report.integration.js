import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';

import {
  createManualCharge,
  cancelManualCharge,
} from '../src/services/cobrancaService.js';

import {
  createCashRegister,
  openCashSession,
} from '../src/services/caixaService.js';

import { receivePayment } from '../src/services/pagamentoService.js';
import { reversePayment } from '../src/services/estornoService.js';
import { generateMembershipInvoices } from '../src/services/geracaoMensalidadeService.js';
import { generateLessonInvoices } from '../src/services/geracaoMensalidadeAulaService.js';

import { getPeopleReport } from '../src/services/relatorioPessoasService.js';
import { getDashboard } from '../src/services/dashboardService.js';
import { todayBrazil } from '../src/utils/mensalidade.js';

test('relatório de pessoas: vigência, pessoas únicas, mensalidades, inadimplência e permissões', async () => {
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
          name: 'Teste relatórios',
          email: suffix + '@example.invalid',
          passwordHash: 'sintetico',
        },
      });

      const saas = await createPlan(db, platform.id, {
        name: 'Plano ' + suffix,
        amount: '100.00',
        trialDays: 0,
        toleranceDays: 0,
        userLimit: 10,
        courtLimit: 5,
      });

      async function arena(n) {
        const result = await createArena(db, platform.id, {
          name: 'Arena ' + n,
          slug: 'people-' + n + '-' + suffix,
          ownerName: 'Dono',
          ownerEmail: n + '-' + suffix + '@example.invalid',
          ownerPassword: 'Senha sintética exclusiva de teste',
        });

        await assignSubscription(
          db, platform.id, result.arena.id, {
            versionId: saas.versions[0].id,
            status: 'ACTIVE',
          }
        );

        return {
          arenaId: result.arena.id,
          userId: result.owner.id,
        };
      }

      const actor = await arena('a');
      const other = await arena('b');
      const arenaId = actor.arenaId;

      const today = todayBrazil();

      const yesterday = new Date(today.getTime() - 86400000);
      const tomorrow = new Date(today.getTime() + 86400000);

      const date = value => value.toISOString().slice(0, 10);

      const period = {
        from: date(today).slice(0, 7) + '-01',
        to: date(today),
      };

      const client = await tx.client.create({
        data: { arenaId, name: 'Associado e aluno' },
      });

      const future = await tx.client.create({
        data: { arenaId, name: 'Aluno futuro' },
      });

      await tx.client.create({
        data: {
          arenaId,
          name: 'Cliente inativo',
          active: false,
          createdAt: new Date('2000-01-01T12:00:00Z'),
        },
      });

      await tx.client.create({
        data: {
          arenaId: other.arenaId,
          name: 'Cliente externo',
        },
      });

      // Associação.

      const associationPlan = await tx.associationPlan.create({
        data: {
          arenaId,
          name: 'Mensal associação',
          amount: '60.00',
          dueDay: 1,
        },
      });

      const group = await tx.associationGroup.create({
        data: {
          arenaId,
          name: 'Grupo A',
          planId: associationPlan.id,
        },
      });

      const member = await tx.associationMember.create({
        data: {
          arenaId,
          clientId: client.id,
          groupId: group.id,
          planId: associationPlan.id,
          startsOn: today,
          monthlyAmount: '60.00',
          dueDay: 1,
        },
      });

      assert.equal(
        await generateMembershipInvoices(
          tx, arenaId, member.id
        ),
        1
      );

      // Duas matrículas vigentes para a mesma pessoa.
      // Uma mensal e outra por aula.

      const monthly = await tx.lessonPlan.create({
        data: {
          arenaId,
          name: 'Mensal aulas',
          billingKind: 'MONTHLY',
          amount: '100.00',
          dueDay: 1,
        },
      });

      const perClass = await tx.lessonPlan.create({
        data: {
          arenaId,
          name: 'Por aula',
          billingKind: 'PER_CLASS',
          amount: '30.00',
        },
      });

      async function makeClass(name) {
        return tx.lessonClass.create({
          data: {
            arenaId,
            name,
            modality: 'Beach Tennis',
            kind: 'COLLECTIVE',
            capacity: 8,
          },
        });
      }

      const first = await makeClass('Iniciante');
      const second = await makeClass('Intermediário');

      const enrollment = await tx.lessonEnrollment.create({
        data: {
          arenaId,
          clientId: client.id,
          lessonClassId: first.id,
          lessonPlanId: monthly.id,
          billingKind: 'MONTHLY',
          amount: '100.00',
          dueDay: 1,
          startDate: today,
        },
      });

      await tx.lessonEnrollment.create({
        data: {
          arenaId,
          clientId: client.id,
          lessonClassId: second.id,
          lessonPlanId: perClass.id,
          billingKind: 'PER_CLASS',
          amount: '30.00',
          startDate: today,
        },
      });

      await tx.lessonEnrollment.create({
        data: {
          arenaId,
          clientId: future.id,
          lessonClassId: second.id,
          lessonPlanId: perClass.id,
          billingKind: 'PER_CLASS',
          amount: '30.00',
          startDate: tomorrow,
        },
      });

      assert.equal(
        await generateLessonInvoices(
          tx, arenaId, enrollment.id
        ),
        1
      );

      // Recebimento parcial de mensalidade e estorno.

      const charge = await tx.charge.findFirstOrThrow({
        where: {
          arenaId,
          category: 'MEMBERSHIP',
          clientId: client.id,
        },
      });

      const register = await createCashRegister(db, actor, {
        name: 'Caixa relatório',
      });

      const session = await openCashSession(db, actor, {
        cashRegisterId: register.id,
        openingAmount: '0.00',
        openingKey: randomUUID(),
      });

      const payment = await receivePayment(db, actor, {
        sessionId: session.id,
        payerClientId: client.id,
        method: 'PIX',
        amount: '30.00',
        tenderedAmount: '30.00',
        changeAmount: '0.00',
        operationKey: randomUUID(),
        allocations: [{
          chargeId: charge.id,
          amount: '30.00',
        }],
      });

      await reversePayment(db, actor, payment.id, {
        sessionId: session.id,
        operationKey: randomUUID(),
        reason: 'Estorno sintético',
        allocations: [{
          chargeId: charge.id,
          amount: '10.00',
        }],
      });

      // Cobranças vencida, futura e cancelada.

      const makeCharge = (amount, dueDate) =>
        createManualCharge(db, actor, {
          clientId: client.id,
          description: 'Cobrança sintética',
          amount,
          competenceDate: date(yesterday),
          dueDate: date(dueDate),
          operationKey: randomUUID(),
        });

      await makeCharge('40.00', yesterday);
      await makeCharge('25.00', tomorrow);

      const canceled = await makeCharge('30.00', yesterday);

      await cancelManualCharge(db, actor, canceled.id, {
        cancelKey: randomUUID(),
        cancelReason: 'Cancelamento sintético',
      });

      const report = await getPeopleReport(db, actor, period);

      assert.equal(report.clients.totalCount, 3);
      assert.equal(report.clients.activeCount, 2);
      assert.equal(report.clients.inactiveCount, 1);
      assert.equal(report.clients.newCount, 2);

      assert.equal(report.associations.activePeople, 1);
      assert.equal(report.associations.activeLinks, 1);
      assert.equal(report.associations.byGroup[0].id, group.id);

      assert.equal(report.lessons.activePeople, 1);
      assert.equal(report.lessons.activeLinks, 2);
      assert.equal(report.lessons.scheduledLinks, 1);
      assert.equal(report.lessons.byGroup.length, 2);

      assert.equal(report.combined.activePeople, 1);

      assert.equal(report.monthlyCharges.chargeCount, 2);
      assert.equal(report.monthlyCharges.billedAmount, '160.00');
      assert.equal(report.monthlyCharges.paidAmount, '20.00');
      assert.equal(report.monthlyCharges.outstandingAmount, '140.00');

      assert.equal(report.monthlyReceipts.grossAmount, '30.00');
      assert.equal(report.monthlyReceipts.reversedAmount, '10.00');
      assert.equal(report.monthlyReceipts.netAmount, '20.00');

      assert.equal(report.debts.outstandingAmount, '205.00');
      assert.equal(report.debts.overdueAmount, '40.00');
      assert.equal(report.debts.overdueClients, 1);
      assert.equal(report.debts.ranking.length, 1);
      assert.equal(report.debts.ranking[0].clientId, client.id);

      // Reconciliação com indicadores existentes.

      const dashboard = await getDashboard(db, actor, period);

      assert.equal(
        report.debts.outstandingAmount,
        dashboard.receivables.outstandingAmount
      );

      assert.equal(
        report.debts.overdueAmount,
        dashboard.receivables.overdueAmount
      );

      // Isolamento entre arenas.

      const external = await getPeopleReport(db, other, period);

      assert.equal(external.clients.totalCount, 1);
      assert.equal(external.lessons.activeLinks, 0);
      assert.equal(external.debts.outstandingAmount, '0.00');

      // Garçom sem acesso a relatórios gerais,
      // mesmo com permissão individual de clientes.

      const waiterRole = await tx.role.findUniqueOrThrow({
        where: {
          arenaId_kind: { arenaId, kind: 'WAITER' },
        },
      });

      const waiter = await tx.user.create({
        data: {
          arenaId,
          roleId: waiterRole.id,
          name: 'Garçom',
          email: 'waiter-' + suffix + '@example.invalid',
          passwordHash: 'sintetico',
        },
      });

      await tx.userPermission.create({
        data: {
          arenaId,
          userId: waiter.id,
          permission: 'clients.read',
          allowed: true,
        },
      });

      await assert.rejects(
        getPeopleReport(db, {
          arenaId,
          userId: waiter.id,
        }, period),
        /Acesso negado/
      );

      await assert.rejects(
        getPeopleReport(db, actor, {
          ...period,
          arenaId: other.arenaId,
        }),
        /período válido/
      );

      // Financeiro pode ver saldos, mas não nomes de
      // clientes quando não possui clients.read.

      const financeRole = await tx.role.findUniqueOrThrow({
        where: {
          arenaId_kind: { arenaId, kind: 'FINANCE' },
        },
      });

      const limited = await tx.user.create({
        data: {
          arenaId,
          roleId: financeRole.id,
          name: 'Financeiro limitado',
          email: 'finance-' + suffix + '@example.invalid',
          passwordHash: 'sintetico',
        },
      });

      await tx.userPermission.createMany({
        data: [
          'charges.read',
          'clients.read',
          'associations.read',
          'lessons.read',
          'payments.read',
        ].map(permission => ({
          arenaId,
          userId: limited.id,
          permission,
          allowed: permission === 'charges.read',
        })),
      });

      const restricted = await getPeopleReport(db, {
        arenaId,
        userId: limited.id,
      }, period);

      assert.equal(restricted.debts.overdueAmount, '40.00');
      assert.equal(restricted.debts.ranking, undefined);
      assert.equal(restricted.clients, undefined);
      assert.equal(restricted.associations, undefined);
      assert.equal(restricted.lessons, undefined);
      assert.equal(restricted.monthlyReceipts, undefined);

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
