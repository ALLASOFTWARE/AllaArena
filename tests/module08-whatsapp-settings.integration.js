import * as lessons from '../src/services/aulaService.js';

import {
  generateLessonInvoices,
} from '../src/services/geracaoMensalidadeAulaService.js';

import {
  generateMonthlyWhatsAppReminders,
  getMonthlyReminderSource,
} from '../src/services/whatsappMonthlyService.js';

import {
  createPlan as createAssociationPlan,
  createGroup,
  createMember,
  cancelMembershipCharge,
} from '../src/services/associacaoService.js';

import {
  generateMembershipInvoices,
} from '../src/services/geracaoMensalidadeService.js';

import {
  createCashRegister,
  openCashSession,
} from '../src/services/caixaService.js';

import {
  receivePayment,
} from '../src/services/pagamentoService.js';

import { todayBrazil } from '../src/utils/mensalidade.js';
import { brazilScheduledAt } from '../src/utils/whatsappMonthly.js';

import {
  enqueueWhatsAppMessage,
  claimWhatsAppMessage,
  finishWhatsAppClaim,
  recoverExpiredWhatsAppClaims,
} from '../src/services/whatsappQueueService.js';

import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';

import { createDatabase } from '../src/config/database.js';
import { loadConfig } from '../src/config/env.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';

import {
  getWhatsAppSettings,
  saveWhatsAppSettings,
  verifyWhatsAppConnection,
  saveWhatsAppMonthlyPolicy,
  listWhatsAppTemplates,
  saveWhatsAppTemplate,
  getWhatsAppPreference,
  saveWhatsAppPreference,
} from '../src/services/whatsappService.js';

test('WhatsApp: configuração, credenciais, isolamento e consentimento', async () => {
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
          name: 'Teste WhatsApp',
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

      async function arena(n) {
        const result = await createArena(db, platform.id, {
          name: 'Arena ' + n,
          slug: 'whatsapp-' + n + '-' + suffix,
          ownerName: 'Dono',
          ownerEmail: n + '-' + suffix + '@example.invalid',
          ownerPassword: 'Senha sintética exclusiva de teste',
        });

        await assignSubscription(
          db, platform.id, result.arena.id, {
            versionId: plan.versions[0].id,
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

      const env = {
        NODE_ENV: 'test',
        EVOLUTION_ALLOWED_BASE_URLS:
          'https://evolution.example.invalid',
        WHATSAPP_ENCRYPTION_KEY:
          randomBytes(32).toString('base64'),
      };

      const defaults = await getWhatsAppSettings(db, actor);

      assert.equal(defaults.version, 0);
      assert.equal(defaults.active, false);
      assert.equal(defaults.automationEnabled, false);
      assert.equal(defaults.hasApiKey, false);

      const input = {
        expectedVersion: 0,
        baseUrl: 'https://evolution.example.invalid',
        apiKey: 'chave-sintetica-de-teste',
        windowStartMinute: 480,
        windowEndMinute: 1080,
        defaultSendMinute: 540,
      };

      const settings = await saveWhatsAppSettings(
        db, actor, input, env
      );

      assert.equal(settings.version, 1);
      assert.equal(settings.hasApiKey, true);
      assert.equal(settings.active, false);
      assert.equal(settings.automationEnabled, false);
      assert.equal(settings.apiKey, undefined);
      assert.equal(settings.apiKeyCiphertext, undefined);

      const stored = await tx.whatsAppConnection.findUniqueOrThrow({
        where: { arenaId: actor.arenaId },
      });

      assert.notEqual(
        stored.apiKeyCiphertext,
        input.apiKey
      );

      assert.ok(stored.apiKeyCiphertext.startsWith('v1.'));

      await assert.rejects(
        saveWhatsAppSettings(db, actor, input, env),
        /Configuração alterada/
      );

      await assert.rejects(
        saveWhatsAppSettings(db, actor, {
          ...input,
          expectedVersion: 1,
          baseUrl: 'https://externo.invalid',
        }, env),
        /Servidor Evolution não autorizado/
      );

      const external = await getWhatsAppSettings(db, other);

      assert.equal(external.hasApiKey, false);
      assert.notEqual(
        external.instanceName,
        settings.instanceName
      );


      // Verificação da conexão sem comunicação externa.

      const fetchImpl = async url => {
        if (url === input.baseUrl + '/') {
          return Response.json({ version: '2.4.0' });
        }

        if (url.includes('/fetchInstances?')) {
          return Response.json([{
            name: settings.instanceName,
            integration: 'WHATSAPP-BUSINESS',
          }]);
        }

        return Response.json({
          instance: {
            instanceName: settings.instanceName,
            state: 'open',
          },
        });
      };

      await assert.rejects(
        verifyWhatsAppConnection(db, other, {
          expectedVersion: 1,
        }, { env, fetchImpl }),
        /Configure a conexão primeiro/
      );

      const verified = await verifyWhatsAppConnection(
        db, actor, {
          expectedVersion: settings.version,
        }, { env, fetchImpl }
      );

      assert.equal(verified.settings.status, 'CONNECTED');
      assert.equal(verified.settings.providerVersion, '2.4.0');
      assert.equal(verified.settings.active, false);
      assert.equal(verified.settings.automationEnabled, false);
      assert.equal(verified.settings.apiKeyCiphertext, undefined);
      assert.equal(verified.reason, null);

      const checked = await getWhatsAppSettings(db, actor);

      assert.equal(checked.status, 'CONNECTED');
      assert.equal(checked.version, verified.settings.version);

      await assert.rejects(
        verifyWhatsAppConnection(db, actor, {
          expectedVersion: checked.version,
        }, { env, fetchImpl }),
        /Aguarde antes de verificar novamente/
      );

      await assert.rejects(
        verifyWhatsAppConnection(db, actor, {
          expectedVersion: settings.version,
        }, { env, fetchImpl }),
        /Configuração alterada/
      );

      await tx.whatsAppConnection.update({
        where: { arenaId: actor.arenaId },
        data: {
          lastCheckedAt: new Date(Date.now() - 60000),
        },
      });

      const failed = await verifyWhatsAppConnection(
        db, actor, {
          expectedVersion: checked.version,
        }, {
          env,
          fetchImpl: async () =>
            Response.json({}, { status: 401 }),
        }
      );

      assert.equal(failed.settings.status, 'ERROR');
      assert.equal(failed.settings.active, false);
      assert.equal(failed.settings.automationEnabled, false);
      assert.equal(failed.reason, 'AUTH_FAILED');


      // Uma resposta antiga não pode sobrescrever
      // credenciais alteradas durante a verificação.

      await tx.whatsAppConnection.update({
        where: { arenaId: actor.arenaId },
        data: {
          lastCheckedAt: new Date(Date.now() - 60000),
        },
      });

      await assert.rejects(
        verifyWhatsAppConnection(db, actor, {
          expectedVersion: failed.settings.version,
        }, {
          env,
          fetchImpl: async url => {
            if (url === input.baseUrl + '/') {
              await saveWhatsAppSettings(db, actor, {
                ...input,
                expectedVersion: failed.settings.version + 1,
                apiKey: 'nova-chave-sintetica',
              }, env);
            }

            return fetchImpl(url);
          },
        }),
        /Configuração alterada/
      );

      const replaced = await getWhatsAppSettings(db, actor);

      assert.equal(replaced.status, 'DISCONNECTED');
      assert.equal(replaced.active, false);
      assert.equal(replaced.automationEnabled, false);
      assert.equal(replaced.providerVersion, null);

      const policy = await saveWhatsAppMonthlyPolicy(
        db, actor, {
          expectedVersion: replaced.version,
          monthlyBeforeDays: 5,
          monthlyAfterDays: 2,
        }
      );

      assert.equal(policy.monthlyBeforeDays, 5);
      assert.equal(policy.monthlyAfterDays, 2);



      const client = await tx.client.create({
        data: {
          arenaId: actor.arenaId,
          name: 'Cliente sintético',
          phone: '83999991234',
        },
      });


      const templates = await listWhatsAppTemplates(db, actor);

      assert.equal(templates.length, 8);
      assert.ok(templates.every(t => !t.enabled));

      const templateInput = {
        expectedVersion: 0,
        providerName: 'mensalidade_vencimento',
        language: 'pt_BR',
        bodyParameters: [
          'CLIENT_NAME',
          'AMOUNT_DUE',
          'DUE_DATE',
        ],
        enabled: true,
      };

      const template = await saveWhatsAppTemplate(
        db, actor, 'MONTHLY_DUE', templateInput
      );

      assert.equal(template.version, 1);
      assert.equal(template.enabled, true);
      assert.equal(template.providerApproval, 'NOT_VERIFIED');

      await assert.rejects(
        saveWhatsAppTemplate(
          db, actor, 'MONTHLY_DUE', templateInput
        ),
        /Configuração alterada/
      );

      const externalTemplates = await listWhatsAppTemplates(
        db, other
      );

      assert.ok(
        externalTemplates.every(t => t.version === 0)
      );

      const starting = await getWhatsAppPreference(
        db, actor, client.id
      );

      assert.equal(starting.enabled, false);
      assert.equal(starting.eligible, false);

      await assert.rejects(
        saveWhatsAppPreference(db, actor, client.id, {
          expectedVersion: 0,
          action: 'ENABLE',
        }),
        /Consentimento válido necessário/
      );

      await assert.rejects(
        getWhatsAppPreference(db, other, client.id),
        /Cliente não encontrado/
      );

      const consent = await saveWhatsAppPreference(
        db, actor, client.id, {
          expectedVersion: 0,
          action: 'GRANT',
          consentPhone: '+5583999991234',
          consentSource: 'Autorização sintética',
        }
      );

      assert.equal(consent.consentStatus, 'GRANTED');
      assert.equal(consent.enabled, false);

      const enabled = await saveWhatsAppPreference(
        db, actor, client.id, {
          expectedVersion: consent.version,
          action: 'ENABLE',
        }
      );

      assert.equal(enabled.enabled, true);
      assert.equal(enabled.eligible, true);

      // Registro estritamente sintético para validar
      // a unicidade da fila no PostgreSQL.

      const scheduledAt = new Date('2026-12-29T12:00:00Z');

      const message = {
        arenaId: actor.arenaId,
        connectionId: stored.id,
        clientId: client.id,
        templateId: template.id,
        kind: 'MONTHLY_DUE',
        sourceId: randomUUID(),
        occurrenceDate: new Date('2026-12-29T00:00:00Z'),
        recipientPhone: '+5583999991234',
        templateName: template.providerName,
        templateVersion: template.version,
        language: template.language,
        scheduledAt,
        nextAttemptAt: scheduledAt,
      };

      const firstMessage = await tx.whatsAppMessage.createMany({
        data: [message],
        skipDuplicates: true,
      });

      const duplicateMessage = await tx.whatsAppMessage.createMany({
        data: [message],
        skipDuplicates: true,
      });

      assert.equal(firstMessage.count, 1);
      assert.equal(duplicateMessage.count, 0);

      const queueEvent = {
        arenaId: actor.arenaId,
        clientId: client.id,
        kind: 'MONTHLY_DUE',
        sourceId: randomUUID(),
        occurrenceDate: new Date('2026-12-29T00:00:00Z'),
        scheduledAt: new Date('2026-12-29T11:45:00Z'),
      };

      assert.deepEqual(
        await enqueueWhatsAppMessage(tx, queueEvent),
        {
          queued: false,
          reason: 'CONNECTION_DISABLED',
        }
      );

      // Ativação estritamente sintética, dentro do rollback.
      // Não existe envio real.

      await tx.whatsAppConnection.update({
        where: { arenaId: actor.arenaId },
        data: {
          status: 'CONNECTED',
          active: true,
          automationEnabled: true,
          providerVersion: '2.4.0',
        },
      });

      assert.equal(
        (await enqueueWhatsAppMessage(tx, queueEvent)).queued,
        true
      );

      assert.deepEqual(
        await enqueueWhatsAppMessage(tx, queueEvent),
        { queued: false, reason: 'DUPLICATE' }
      );

      const claim = await claimWhatsAppMessage(
        tx, actor.arenaId, scheduledAt
      );

      assert.ok(claim);
      assert.equal(claim.attemptCount, 1);

      assert.equal(
        await finishWhatsAppClaim(tx, claim, {
          status: 'UNKNOWN',
          errorCode: 'TEST_UNCERTAIN',
        }, scheduledAt),
        true
      );

      const uncertain = await tx.whatsAppMessage.findUniqueOrThrow({
        where: { id: claim.id },
      });

      assert.equal(uncertain.status, 'UNKNOWN');
      assert.equal(uncertain.leaseToken, null);
      assert.equal(uncertain.nextAttemptAt, null);

      const secondClaim = await claimWhatsAppMessage(
        tx, actor.arenaId, scheduledAt
      );

      assert.ok(secondClaim);
      assert.notEqual(secondClaim.id, claim.id);

      const expiredAt = new Date(
        scheduledAt.getTime() + 61000
      );

      assert.equal(
        await recoverExpiredWhatsAppClaims(
          tx, actor.arenaId, expiredAt
        ),
        1
      );

      assert.equal(
        await finishWhatsAppClaim(tx, secondClaim, {
          status: 'ACCEPTED',
          providerMessageId: 'synthetic-message',
        }, expiredAt),
        false
      );

      const expired = await tx.whatsAppMessage.findUniqueOrThrow({
        where: { id: secondClaim.id },
      });

      assert.equal(expired.status, 'UNKNOWN');
      assert.equal(expired.lastErrorCode, 'LEASE_EXPIRED');

      assert.equal(
        await claimWhatsAppMessage(
          tx, actor.arenaId, expiredAt
        ),
        null
      );

      await tx.whatsAppConnection.update({
        where: { arenaId: actor.arenaId },
        data: {
          status: 'DISCONNECTED',
          active: false,
          automationEnabled: false,
        },
      });






      // Geração de lembretes a partir de cobranças reais,
      // sempre no banco de testes e dentro do rollback.

      const monthlyToday = todayBrazil();

      const monthlyNow = brazilScheduledAt(
        monthlyToday, 540
      );

      const associationPlan = await createAssociationPlan(
        db, actor, {
          name: 'Plano de teste WhatsApp',
          amount: '60.00',
          dueDay: monthlyToday.getUTCDate(),
        }
      );

      async function makeMonthly(clientId, label) {
        const group = await createGroup(db, actor, {
          name: 'Grupo ' + label,
          planId: associationPlan.id,
          schedules: [{
            weekDay: 1,
            startMinute: 1080,
            endMinute: 1200,
          }],
        });

        const member = await createMember(db, actor, {
          clientId,
          groupId: group.id,
          startsOn: monthlyToday.toISOString().slice(0, 10),
        });

        await generateMembershipInvoices(
          tx, actor.arenaId, member.id
        );

        return tx.charge.findFirstOrThrow({
          where: {
            arenaId: actor.arenaId,
            origin: { membershipId: member.id },
          },
        });
      }

      const partialMonthly = await makeMonthly(
        client.id, 'Parcial'
      );

      const paidMonthly = await makeMonthly(
        client.id, 'Quitada'
      );

      const canceledMonthly = await makeMonthly(
        client.id, 'Cancelada'
      );

      const noConsentClient = await tx.client.create({
        data: {
          arenaId: actor.arenaId,
          name: 'Cliente sem autorização',
          phone: '83988880000',
        },
      });

      await makeMonthly(
        noConsentClient.id,
        'Sem consentimento'
      );

      await cancelMembershipCharge(
        db, actor,
        canceledMonthly.originId
          ? (await tx.chargeOrigin.findUniqueOrThrow({
              where: { id: canceledMonthly.originId },
            })).membershipId
          : null,
        canceledMonthly.id,
        {
          expectedVersion: canceledMonthly.version,
          cancelKey: randomUUID(),
          cancelReason: 'Cancelamento sintético',
        }
      );

      const register = await createCashRegister(
        db, actor, { name: 'Caixa WhatsApp' }
      );

      const cashSession = await openCashSession(
        db, actor, {
          cashRegisterId: register.id,
          openingAmount: '0.00',
          openingKey: randomUUID(),
        }
      );

      async function payMonthly(charge, amount) {
        return receivePayment(db, actor, {
          sessionId: cashSession.id,
          method: 'CASH',
          amount,
          tenderedAmount: amount,
          changeAmount: '0.00',
          operationKey: randomUUID(),
          allocations: [{
            chargeId: charge.id,
            amount,
          }],
        });
      }

      await payMonthly(partialMonthly, '20.00');
      await payMonthly(paidMonthly, '60.00');

      await tx.whatsAppConnection.update({
        where: { arenaId: actor.arenaId },
        data: {
          status: 'CONNECTED',
          active: true,
          automationEnabled: true,
        },
      });

      const generated = await generateMonthlyWhatsAppReminders(
        db, actor.arenaId, monthlyNow
      );

      assert.equal(generated.queued, 1);

      const reminder = await tx.whatsAppMessage.findFirstOrThrow({
        where: {
          arenaId: actor.arenaId,
          sourceId: partialMonthly.id,
          kind: 'MONTHLY_DUE',
        },
      });

      const source = await getMonthlyReminderSource(
        tx, reminder, monthlyToday
      );

      assert.equal(source.amountDue, '40.00');

      assert.equal(
        (await generateMonthlyWhatsAppReminders(
          db, actor.arenaId, monthlyNow
        )).queued,
        0
      );

      await payMonthly(partialMonthly, '40.00');

      const whatsappLessonPlan = await lessons.createPlan(
        db, actor, {
          ...{
        name: 'Plano mensal',
        billingKind: 'MONTHLY',
        amount: '120.50',
        dueDay: 10,
      },
          name: 'Plano mensal WhatsApp',
          amount: '90.00',
          dueDay: monthlyToday.getUTCDate(),
        }
      );

      const whatsappLessonClass = await lessons.createClass(
        db, actor, {
          name: 'Turma WhatsApp',
          modality: 'Beach Tennis',
          kind: 'COLLECTIVE',
        }
      );

      const whatsappLessonEnrollment =
        await lessons.createEnrollment(
          db, actor, {
            clientId: client.id,
            lessonClassId: whatsappLessonClass.id,
            lessonPlanId: whatsappLessonPlan.id,
            startDate: monthlyToday.toISOString().slice(0, 10),
            amount: '90.00',
            dueDay: monthlyToday.getUTCDate(),
          }
        );

      await generateLessonInvoices(
        tx,
        actor.arenaId,
        whatsappLessonEnrollment.id
      );

      const lessonInvoice = await tx.charge.findFirstOrThrow({
        where: {
          arenaId: actor.arenaId,
          originKind: 'LESSON_ENROLLMENT',
          origin: {
            lessonEnrollmentId: whatsappLessonEnrollment.id,
          },
        },
      });

      assert.equal(
        (await generateMonthlyWhatsAppReminders(
          db, actor.arenaId, monthlyNow
        )).queued,
        1
      );

      const lessonReminder =
        await tx.whatsAppMessage.findFirstOrThrow({
          where: {
            arenaId: actor.arenaId,
            sourceId: lessonInvoice.id,
            kind: 'MONTHLY_DUE',
          },
        });

      assert.equal(
        (await getMonthlyReminderSource(
          tx, lessonReminder, monthlyToday
        )).amountDue,
        '90.00'
      );

      await payMonthly(lessonInvoice, '30.00');

      assert.equal(
        (await getMonthlyReminderSource(
          tx, lessonReminder, monthlyToday
        )).amountDue,
        '60.00'
      );

      // Datas simuladas: cinco dias antes e dois depois.

      for (const [kind, offset] of [
        ['MONTHLY_BEFORE_DUE', -5],
        ['MONTHLY_OVERDUE', 2],
      ]) {
        await saveWhatsAppTemplate(db, actor, kind, {
          ...templateInput,
          providerName: kind.toLowerCase(),
        });

        const reminderDate = new Date(
          monthlyToday.getTime() + offset * 86400000
        );

        const reminderNow = brazilScheduledAt(
          reminderDate, 540
        );

        assert.equal(
          (await generateMonthlyWhatsAppReminders(
            db, actor.arenaId, reminderNow
          )).queued,
          1
        );

        assert.equal(
          await tx.whatsAppMessage.count({
            where: {
              arenaId: actor.arenaId,
              sourceId: lessonInvoice.id,
              kind,
            },
          }),
          1
        );

        assert.equal(
          (await generateMonthlyWhatsAppReminders(
            db, actor.arenaId, reminderNow
          )).queued,
          0
        );
      }

      await payMonthly(lessonInvoice, '60.00');

      assert.equal(
        await getMonthlyReminderSource(
          tx, lessonReminder, monthlyToday
        ),
        null
      );



      assert.equal(
        await getMonthlyReminderSource(
          tx, reminder, monthlyToday
        ),
        null
      );

      await tx.whatsAppConnection.update({
        where: { arenaId: actor.arenaId },
        data: {
          status: 'DISCONNECTED',
          active: false,
          automationEnabled: false,
        },
      });


      // NOTIFICAÇÕES DE FIADO, RESERVAS E RECEBIMENTOS

      {
        const whatsapp = await import(
          '../src/services/whatsappService.js'
        );

        const notifications = await import(
          '../src/services/whatsappNotificationsService.js'
        );

        const dates = await import(
          '../src/utils/whatsappNotifications.js'
        );

        const clock = await import(
          '../src/utils/whatsappMonthly.js'
        );

        const calendar = await import(
          '../src/utils/mensalidade.js'
        );

        const charges = await import(
          '../src/services/cobrancaService.js'
        );

        const payments = await import(
          '../src/services/pagamentoService.js'
        );

        const reversals = await import(
          '../src/services/estornoService.js'
        );

        const courts = await import(
          '../src/services/quadraService.js'
        );

        const agenda = await import(
          '../src/services/agendaService.js'
        );

        const queue = await import(
          '../src/services/whatsappQueueService.js'
        );

        // Horário sintético dentro da janela permitida.

        let date = calendar.todayBrazil();

        let now = clock.brazilScheduledAt(
          date, 1079
        );

        if (now.getTime() <= Date.now() + 60000) {
          date = dates.addDays(date, 1);
          now = clock.brazilScheduledAt(date, 540);
        }

        const dateText = d =>
          d.toISOString().slice(0, 10);

        const current = await whatsapp.getWhatsAppSettings(
          db, actor
        );

        const configured =
          await whatsapp.saveWhatsAppNotificationPolicy(
            db, actor, {
              expectedVersion: current.version,
              creditWeekDay: date.getUTCDay(),
              reservationReminderDays: 1,
            }
          );

        assert.equal(
          configured.creditWeekDay,
          date.getUTCDay()
        );

        await assert.rejects(
          whatsapp.saveWhatsAppNotificationPolicy(
            db, actor, {
              expectedVersion: current.version,
              creditWeekDay: 1,
              reservationReminderDays: 1,
            }
          ),
          /Configuração alterada/
        );

        for (const kind of dates.notificationKinds) {
          await whatsapp.saveWhatsAppTemplate(
            db, actor, kind, {
              expectedVersion: 0,
              providerName: kind.toLowerCase(),
              language: 'pt_BR',
              bodyParameters: ['CLIENT_NAME'],
              enabled: true,
            }
          );
        }

        // Ativação exclusivamente sintética.
        // Não existe comunicação externa neste teste.

        const startedAt = new Date(Date.now() - 3600000);

        await tx.whatsAppConnection.update({
          where: { arenaId: actor.arenaId },
          data: {
            active: true,
            automationEnabled: true,
            status: 'CONNECTED',
            automationStartedAt: startedAt,
          },
        });

        await tx.whatsAppTemplate.updateMany({
          where: {
            arenaId: actor.arenaId,
            kind: { in: dates.notificationKinds },
          },
          data: {
            updatedAt: startedAt,
          },
        });

        const customer = await tx.client.create({
          data: {
            arenaId: actor.arenaId,
            name: 'Cliente notificações',
            phone: '83999995678',
          },
        });

        const consent =
          await whatsapp.saveWhatsAppPreference(
            db, actor, customer.id, {
              expectedVersion: 0,
              action: 'GRANT',
              consentPhone: '+5583999995678',
              consentSource: 'Consentimento sintético',
            }
          );

        await whatsapp.saveWhatsAppPreference(
          db, actor, customer.id, {
            expectedVersion: consent.version,
            action: 'ENABLE',
          }
        );

        const debt = await charges.createManualCharge(
          db, actor, {
            clientId: customer.id,
            amount: '100.00',
            description: 'Consumo para teste',
            competenceDate: dateText(calendar.todayBrazil()),
            operationKey: randomUUID(),
          }
        );

        const session = await tx.cashSession.findFirstOrThrow({
          where: {
            arenaId: actor.arenaId,
            operatorId: actor.userId,
            closedAt: null,
          },
        });

        async function pay(amount) {
          return payments.receivePayment(db, actor, {
            sessionId: session.id,
            payerClientId: customer.id,
            method: 'CASH',
            amount,
            tenderedAmount: amount,
            changeAmount: '0.00',
            operationKey: randomUUID(),
            allocations: [{
              chargeId: debt.id,
              amount,
            }],
          });
        }

        await pay('40.00');

        const payment = await tx.payment.findFirstOrThrow({
          where: {
            arenaId: actor.arenaId,
            payerClientId: customer.id,
            allocations: {
              some: { chargeId: debt.id },
            },
          },
        });

        const court = await courts.createCourt(
          db, actor, {
            name: 'Quadra notificações',
            modalities: ['Beach Tennis'],
            hourlyRate: '60.00',
          }
        );

        const reservations = await agenda.createReservation(
          db, actor, {
            courtId: court.id,
            clientId: customer.id,
            date: dateText(dates.addDays(date, 1)),
            startMinute: 1080,
            endMinute: 1140,
            weeks: 2,
            operationKey: randomUUID(),
          }
        );

        const reservation = reservations[0];

        // Cliente sem consentimento não recebe notificações.

        const unauthorized = await tx.client.create({
          data: {
            arenaId: actor.arenaId,
            name: 'Sem consentimento',
            phone: '83999995679',
          },
        });

        await charges.createManualCharge(db, actor, {
          clientId: unauthorized.id,
          amount: '80.00',
          description: 'Fiado sem autorização',
          competenceDate: dateText(calendar.todayBrazil()),
          operationKey: randomUUID(),
        });

        await notifications.generateWhatsAppNotifications(
          db, actor.arenaId, now
        );

        const messages = await tx.whatsAppMessage.findMany({
          where: {
            arenaId: actor.arenaId,
            clientId: customer.id,
          },
        });

        assert.deepEqual(
          messages.map(m => m.kind).sort(),
          [...dates.notificationKinds].sort()
        );

        const message = kind =>
          messages.find(m => m.kind === kind);

        const credit = message('CREDIT_REMINDER');
        const receipt = message('PAYMENT_CONFIRMATION');
        const confirmation = message('RESERVATION_CONFIRMATION');
        const reminder = message('RESERVATION_REMINDER');

        const source = m =>
          notifications.getNotificationSource(db, m, now);

        assert.equal(
          (await source(credit)).creditBalance,
          '60.00'
        );

        assert.equal(
          (await source(receipt)).paymentAmount,
          '40.00'
        );

        assert.equal(
          (await source(confirmation)).reservationId,
          reservation.id
        );

        assert.equal(
          (await source(reminder)).reservationId,
          reservation.id
        );

        assert.equal(await tx.whatsAppMessage.count({
          where: {
            arenaId: actor.arenaId,
            clientId: unauthorized.id,
          },
        }), 0);

        // Reprocessamento não duplica mensagens.

        await notifications.generateWhatsAppNotifications(
          db, actor.arenaId, now
        );

        assert.equal(await tx.whatsAppMessage.count({
          where: {
            arenaId: actor.arenaId,
            clientId: customer.id,
          },
        }), 4);

        // Confirmação única mesmo em outra data.

        const tomorrow = dates.addDays(date, 1);

        const duplicate = await queue.enqueueWhatsAppMessage(
          tx, {
            arenaId: actor.arenaId,
            clientId: customer.id,
            sourceId: payment.id,
            kind: 'PAYMENT_CONFIRMATION',
            occurrenceDate: tomorrow,
            scheduledAt: clock.brazilScheduledAt(
              tomorrow, 540
            ),
          }
        );

        assert.equal(duplicate.queued, false);
        assert.equal(duplicate.reason, 'DUPLICATE');

        // Estornos atualizam a mensagem a ser enviada.

        async function reverse(amount) {
          await reversals.reversePayment(
            db, actor, payment.id, {
              sessionId: session.id,
              reason: 'Estorno sintético',
              operationKey: randomUUID(),
              allocations: [{
                chargeId: debt.id,
                amount,
              }],
            }
          );
        }

        await reverse('10.00');

        assert.equal(
          (await source(receipt)).paymentAmount,
          '30.00'
        );

        assert.equal(
          (await source(credit)).creditBalance,
          '70.00'
        );

        await reverse('30.00');

        assert.equal(await source(receipt), null);

        assert.equal(
          (await source(credit)).creditBalance,
          '100.00'
        );

        await agenda.cancelReservation(
          db, actor, reservation.id, {
            expectedVersion: reservation.version,
            reason: 'Cancelamento sintético',
          }
        );

        assert.equal(await source(confirmation), null);
        assert.equal(await source(reminder), null);

        await pay('100.00');

        assert.equal(await source(credit), null);

        // Alterar o dia semanal não permite novo
        // lembrete dentro do intervalo de sete dias.

        await charges.createManualCharge(
          db, actor, {
            clientId: customer.id,
            amount: '10.00',
            description: 'Novo fiado',
            competenceDate: dateText(calendar.todayBrazil()),
            operationKey: randomUUID(),
          }
        );

        const latest = await whatsapp.getWhatsAppSettings(
          db, actor
        );

        await whatsapp.saveWhatsAppNotificationPolicy(
          db, actor, {
            expectedVersion: latest.version,
            creditWeekDay: tomorrow.getUTCDay(),
            reservationReminderDays: 1,
          }
        );

        await notifications.generateWhatsAppNotifications(
          db,
          actor.arenaId,
          clock.brazilScheduledAt(tomorrow, 540)
        );

        assert.equal(await tx.whatsAppMessage.count({
          where: {
            arenaId: actor.arenaId,
            clientId: customer.id,
            kind: 'CREDIT_REMINDER',
          },
        }), 1);

        assert.equal(
          await notifications.getNotificationSource(
            db, {
              ...credit,
              arenaId: other.arenaId,
            }, now
          ),
          null
        );

        await tx.whatsAppConnection.update({
          where: { arenaId: actor.arenaId },
          data: {
            active: false,
            automationEnabled: false,
            automationStartedAt: null,
          },
        });
      }


      // ANIVERSÁRIOS E CONSENTIMENTO ESPECÍFICO

      {
        const whatsapp = await import(
          '../src/services/whatsappService.js'
        );

        const birthdays = await import(
          '../src/services/whatsappBirthdayService.js'
        );

        const calendar = await import(
          '../src/utils/mensalidade.js'
        );

        const clock = await import(
          '../src/utils/whatsappMonthly.js'
        );

        const dates = await import(
          '../src/utils/whatsappNotifications.js'
        );

        const queue = await import(
          '../src/services/whatsappQueueService.js'
        );

        let date = calendar.todayBrazil();
        let now = clock.brazilScheduledAt(date, 1079);

        if (now.getTime() <= Date.now() + 60000) {
          date = dates.addDays(date, 1);
          now = clock.brazilScheduledAt(date, 540);
        }

        const birthday = new Date(Date.UTC(
          2000,
          date.getUTCMonth(),
          date.getUTCDate()
        ));

        const customer = await tx.client.create({
          data: {
            arenaId: actor.arenaId,
            name: 'Cliente aniversário',
            phone: '83999997890',
            birthDate: birthday,
          },
        });

        const grant = {
          action: 'BIRTHDAY_GRANT',
          consentPhone: '+5583999997890',
          consentSource: 'Autorização de aniversário sintética',
        };

        await assert.rejects(
          whatsapp.saveWhatsAppPreference(
            db, actor, customer.id, {
              ...grant,
              expectedVersion: 0,
            }
          ),
          /Consentimento geral válido necessário/
        );

        const general = await whatsapp.saveWhatsAppPreference(
          db, actor, customer.id, {
            expectedVersion: 0,
            action: 'GRANT',
            consentPhone: '+5583999997890',
            consentSource: 'Autorização geral sintética',
          }
        );

        const enabled = await whatsapp.saveWhatsAppPreference(
          db, actor, customer.id, {
            expectedVersion: general.version,
            action: 'ENABLE',
          }
        );

        assert.equal(enabled.eligible, true);
        assert.equal(enabled.birthdayEligible, false);

        await tx.whatsAppConnection.update({
          where: { arenaId: actor.arenaId },
          data: {
            active: true,
            automationEnabled: true,
            status: 'CONNECTED',
            automationStartedAt: new Date(
              Date.now() - 3600000
            ),
          },
        });

        const input = {
          expectedVersion: 0,
          providerName: 'felicitacao_aniversario',
          language: 'pt_BR',
          bodyParameters: ['CLIENT_NAME'],
          enabled: true,
        };

        const template = await whatsapp.saveWhatsAppTemplate(
          db, actor, 'BIRTHDAY', input
        );

        // Autorização geral não autoriza aniversários.

        assert.equal(
          (await birthdays.generateWhatsAppBirthdays(
            db, actor.arenaId, now
          )).queued,
          0
        );

        const specific = await whatsapp.saveWhatsAppPreference(
          db, actor, customer.id, {
            ...grant,
            expectedVersion: enabled.version,
          }
        );

        assert.equal(specific.birthdayEligible, true);

        assert.equal(
          (await birthdays.generateWhatsAppBirthdays(
            db, actor.arenaId, now
          )).queued,
          1
        );

        assert.equal(
          (await birthdays.generateWhatsAppBirthdays(
            db, actor.arenaId, now
          )).queued,
          0
        );

        const message = await tx.whatsAppMessage.findFirstOrThrow({
          where: {
            arenaId: actor.arenaId,
            clientId: customer.id,
            kind: 'BIRTHDAY',
          },
        });

        const source = await birthdays.getBirthdaySource(
          db, message, now
        );

        assert.equal(source.clientId, customer.id);

        // Uma alteração no aniversário não permite
        // uma segunda mensagem no mesmo ano.

        const anotherDate = dates.addDays(
          date,
          date.getUTCMonth() === 11 &&
            date.getUTCDate() === 31 ? -1 : 1
        );

        const duplicate = await queue.enqueueWhatsAppMessage(
          tx, {
            arenaId: actor.arenaId,
            clientId: customer.id,
            sourceId: customer.id,
            kind: 'BIRTHDAY',
            occurrenceDate: anotherDate,
            scheduledAt: clock.brazilScheduledAt(
              anotherDate, 540
            ),
          }
        );

        assert.equal(duplicate.queued, false);
        assert.equal(duplicate.reason, 'DUPLICATE');

        // Revogar aniversários preserva a autorização geral.

        const revokedBirthday =
          await whatsapp.saveWhatsAppPreference(
            db, actor, customer.id, {
              expectedVersion: specific.version,
              action: 'BIRTHDAY_REVOKE',
              consentSource: 'Revogação sintética',
            }
          );

        assert.equal(revokedBirthday.eligible, true);
        assert.equal(revokedBirthday.birthdayEligible, false);

        assert.equal(
          await birthdays.getBirthdaySource(
            db, message, now
          ),
          null
        );

        await whatsapp.saveWhatsAppPreference(
          db, actor, customer.id, {
            ...grant,
            expectedVersion: revokedBirthday.version,
          }
        );

        // Trocar o telefone invalida as duas autorizações.

        await tx.client.update({
          where: { id: customer.id },
          data: { phone: '83999997891' },
        });

        const changed = await whatsapp.getWhatsAppPreference(
          db, actor, customer.id
        );

        assert.equal(changed.consentStatus, 'REVOKED');
        assert.equal(changed.birthdayConsentStatus, 'REVOKED');
        assert.equal(changed.eligible, false);
        assert.equal(changed.birthdayEligible, false);
        assert.equal(changed.needsReconsent, true);

        // Restaurar o telefone anterior não reativa consentimento.

        await tx.client.update({
          where: { id: customer.id },
          data: { phone: '83999997890' },
        });

        const restored = await whatsapp.getWhatsAppPreference(
          db, actor, customer.id
        );

        assert.equal(restored.eligible, false);
        assert.equal(restored.birthdayEligible, false);

        await assert.rejects(
          whatsapp.saveWhatsAppPreference(
            db, actor, customer.id, {
              expectedVersion: restored.version,
              action: 'ENABLE',
            }
          ),
          /Consentimento válido necessário/
        );

        // Isolamento entre arenas.

        assert.equal(
          (await birthdays.generateWhatsAppBirthdays(
            db, other.arenaId, now
          )).queued,
          0
        );

        await whatsapp.saveWhatsAppTemplate(
          db, actor, 'BIRTHDAY', {
            ...input,
            expectedVersion: template.version,
            enabled: false,
          }
        );

        await tx.whatsAppConnection.update({
          where: { arenaId: actor.arenaId },
          data: {
            active: false,
            automationEnabled: false,
            automationStartedAt: null,
          },
        });
      }


      // PROCESSAMENTO SIMULADO DA FILA

      {
        const whatsapp = await import(
          '../src/services/whatsappService.js'
        );

        const birthdays = await import(
          '../src/services/whatsappBirthdayService.js'
        );

        const delivery = await import(
          '../src/services/whatsappDeliveryService.js'
        );

        const calendar = await import(
          '../src/utils/mensalidade.js'
        );

        const clockUtils = await import(
          '../src/utils/whatsappMonthly.js'
        );

        const dates = await import(
          '../src/utils/whatsappNotifications.js'
        );

        // Arena exclusiva para os testes de processamento.

        const deliveryActor = await arena('delivery');

        await whatsapp.saveWhatsAppSettings(
          db, deliveryActor, input, env
        );

        await tx.whatsAppConnection.update({
          where: { arenaId: deliveryActor.arenaId },
          data: {
            active: true,
            automationEnabled: true,
            status: 'CONNECTED',
            providerVersion: '2.4.0',
            automationStartedAt: new Date(
              Date.now() - 3600000
            ),
          },
        });

        await whatsapp.saveWhatsAppTemplate(
          db, deliveryActor, 'BIRTHDAY', {
            expectedVersion: 0,
            providerName: 'aniversario_teste',
            language: 'pt_BR',
            bodyParameters: [
              'CLIENT_NAME',
              'ARENA_NAME',
            ],
            enabled: true,
          }
        );

        let day = calendar.todayBrazil();

        let now = clockUtils.brazilScheduledAt(
          day, 1070
        );

        if (now.getTime() <= Date.now() + 60000) {
          day = dates.addDays(day, 1);
          now = clockUtils.brazilScheduledAt(day, 540);
        }

        const clock = () => new Date(now);

        let counter = 0;

        async function fixture(name) {
          counter++;

          const phone =
            '8399999000' + counter;

          const customer = await tx.client.create({
            data: {
              arenaId: deliveryActor.arenaId,
              name,
              phone,
              birthDate: new Date(Date.UTC(
                2000,
                day.getUTCMonth(),
                day.getUTCDate()
              )),
            },
          });

          const granted =
            await whatsapp.saveWhatsAppPreference(
              db, deliveryActor, customer.id, {
                expectedVersion: 0,
                action: 'GRANT',
                consentPhone: '+55' + phone,
                consentSource: 'Autorização sintética',
              }
            );

          const enabled =
            await whatsapp.saveWhatsAppPreference(
              db, deliveryActor, customer.id, {
                expectedVersion: granted.version,
                action: 'ENABLE',
              }
            );

          await whatsapp.saveWhatsAppPreference(
            db, deliveryActor, customer.id, {
              expectedVersion: enabled.version,
              action: 'BIRTHDAY_GRANT',
              consentPhone: '+55' + phone,
              consentSource: 'Aniversário sintético',
            }
          );

          assert.equal(
            (await birthdays.generateWhatsAppBirthdays(
              db, deliveryActor.arenaId, now
            )).queued,
            1
          );

          const message =
            await tx.whatsAppMessage.findFirstOrThrow({
              where: {
                arenaId: deliveryActor.arenaId,
                clientId: customer.id,
                kind: 'BIRTHDAY',
              },
            });

          return { customer, message, phone };
        }

        const read = fixture =>
          tx.whatsAppMessage.findUniqueOrThrow({
            where: {
              arenaId_id: {
                arenaId: deliveryActor.arenaId,
                id: fixture.message.id,
              },
            },
          });

        async function process(transport) {
          return delivery.processNextWhatsAppMessage(
            db,
            deliveryActor.arenaId,
            { transport, clock }
          );
        }

        // Provedor aceita a mensagem.

        const accepted = await fixture('Aceite sintético');

        let sends = 0;

        await assert.rejects(
          delivery.processNextWhatsAppMessage(
            db, deliveryActor.arenaId, { clock }
          ),
          /Transporte WhatsApp não configurado/
        );

        assert.equal(
          (await read(accepted)).status,
          'PENDING'
        );

        const acceptedResult = await process({
          verifyTemplate: async (connection, template) => {
            assert.equal(
              connection.arenaId,
              deliveryActor.arenaId
            );

            assert.equal(
              template.providerName,
              'aniversario_teste'
            );

            return true;
          },

          sendTemplate: async (connection, payload) => {
            sends++;

            assert.equal(
              payload.phone,
              '+55' + accepted.phone
            );

            assert.deepEqual(payload.parameters, [
              'Aceite sintético',
              'Arena delivery',
            ]);

            assert.equal(payload.language, 'pt_BR');

            return {
              status: 'ACCEPTED',
              providerMessageId: 'synthetic-' + randomUUID(),
            };
          },
        });

        assert.equal(acceptedResult.persisted, true);
        assert.equal(acceptedResult.status, 'ACCEPTED');
        assert.equal(sends, 1);

        const acceptedRow = await read(accepted);

        assert.ok(acceptedRow.acceptedAt);
        assert.equal(acceptedRow.deliveredAt, null);

        // Modelo não aprovado.

        const rejected = await fixture('Modelo rejeitado');

        const rejectedResult = await process({
          verifyTemplate: async () => false,

          sendTemplate: async () => {
            sends++;
            throw new Error('Envio não deveria ocorrer');
          },
        });

        assert.equal(rejectedResult.status, 'FAILED');

        assert.equal(
          (await read(rejected)).lastErrorCode,
          'TEMPLATE_NOT_APPROVED'
        );

        assert.equal(sends, 1);

        // Consentimento revogado durante a verificação.

        const canceled = await fixture('Consentimento revogado');

        const canceledResult = await process({
          verifyTemplate: async () => {
            const preference =
              await whatsapp.getWhatsAppPreference(
                db,
                deliveryActor,
                canceled.customer.id
              );

            await whatsapp.saveWhatsAppPreference(
              db,
              deliveryActor,
              canceled.customer.id, {
                expectedVersion: preference.version,
                action: 'REVOKE',
                consentSource: 'Revogação durante verificação',
              }
            );

            return true;
          },

          sendTemplate: async () => {
            sends++;
            throw new Error('Envio não deveria ocorrer');
          },
        });

        assert.equal(canceledResult.status, 'CANCELED');

        assert.equal(
          (await read(canceled)).lastErrorCode,
          'CONSENT_REQUIRED'
        );

        assert.equal(sends, 1);

        // Resultado desconhecido após tentativa de envio.

        const uncertain = await fixture('Resultado desconhecido');

        const uncertainResult = await process({
          verifyTemplate: async () => true,

          sendTemplate: async () => {
            sends++;
            throw new Error('Timeout sintético');
          },
        });

        assert.equal(uncertainResult.status, 'UNKNOWN');

        const unknown = await read(uncertain);

        assert.equal(
          unknown.lastErrorCode,
          'DELIVERY_RESULT_UNKNOWN'
        );

        assert.equal(unknown.attemptCount, 1);
        assert.equal(unknown.nextAttemptAt, null);

        // Mensagem desconhecida não volta à fila.

        assert.deepEqual(
          await process({
            verifyTemplate: async () => true,
            sendTemplate: async () => {
              sends++;
              throw new Error('Reenvio indevido');
            },
          }),
          { processed: false }
        );

        assert.equal(sends, 2);

        // Tentativas seguras antes de qualquer envio.

        const retried = await fixture('Tentativas seguras');

        const unavailable = {
          verifyTemplate: async () => {
            throw new Error('Falha temporária de consulta');
          },

          sendTemplate: async () => {
            sends++;
            throw new Error('Envio indevido');
          },
        };

        const first = await process(unavailable);

        assert.equal(first.status, 'RETRY_WAIT');

        const firstRow = await read(retried);

        assert.equal(firstRow.attemptCount, 1);
        assert.equal(
          firstRow.nextAttemptAt.getTime(),
          now.getTime() + 60000
        );

        // Respeita o intervalo entre tentativas.

        assert.deepEqual(
          await process(unavailable),
          { processed: false }
        );

        now = new Date(firstRow.nextAttemptAt);

        const second = await process(unavailable);

        assert.equal(second.status, 'RETRY_WAIT');

        const secondRow = await read(retried);

        assert.equal(secondRow.attemptCount, 2);
        assert.equal(
          secondRow.nextAttemptAt.getTime(),
          now.getTime() + 300000
        );

        now = new Date(secondRow.nextAttemptAt);

        const third = await process(unavailable);

        assert.equal(third.status, 'FAILED');

        const thirdRow = await read(retried);

        assert.equal(thirdRow.attemptCount, 3);
        assert.equal(thirdRow.nextAttemptAt, null);
        assert.equal(sends, 2);

        // Recuperação de uma reserva de processamento expirada.

        const queueService = await import(
          '../src/services/whatsappQueueService.js'
        );

        const job = await import(
          '../src/services/whatsappJob.js'
        );

        const expired = await fixture('Processamento expirado');

        const claim = await queueService.claimWhatsAppMessage(
          db, deliveryActor.arenaId, now
        );

        assert.equal(claim.id, expired.message.id);

        now = new Date(
          claim.leaseExpiresAt.getTime() + 1
        );

        const automatic = await fixture('Worker automático');

        const cycle = await job.runWhatsAppCycle(db, {
          clock,

          transport: {
            verifyTemplate: async () => true,

            sendTemplate: async () => ({
              status: 'ACCEPTED',
              providerMessageId: 'worker-' + randomUUID(),
            }),
          },
        });

        assert.ok(cycle.recovered >= 1);
        assert.ok(cycle.processed >= 1);

        const expiredRow = await read(expired);

        assert.equal(expiredRow.status, 'UNKNOWN');
        assert.equal(
          expiredRow.lastErrorCode,
          'LEASE_EXPIRED'
        );
        assert.equal(expiredRow.nextAttemptAt, null);

        assert.equal(
          (await read(automatic)).status,
          'ACCEPTED'
        );

        await tx.whatsAppConnection.update({
          where: { arenaId: deliveryActor.arenaId },
          data: {
            active: false,
            automationEnabled: false,
          },
        });
      }


      {
      // ATIVAÇÃO E HISTÓRICO DO WHATSAPP

      const wa = await import(
        '../src/services/whatsappService.js'
      );

      const queue = await import(
        '../src/services/whatsappQueueService.js'
      );

      const { todayBrazil } = await import(
        '../src/utils/mensalidade.js'
      );

      const { brazilScheduledAt } = await import(
        '../src/utils/whatsappMonthly.js'
      );

      const activationActor = await arena('activation');

      const activationSettings = await saveWhatsAppSettings(
        db, activationActor, input, env
      );

      const activationInput = {
        expectedVersion: activationSettings.version,
        active: true,
        automationEnabled: true,
      };

      await assert.rejects(
        wa.saveWhatsAppActivation(
          db, activationActor, activationInput, env
        ),
        /ainda não homologado/
      );

      // Flags exclusivamente sintéticas, sem envio externo.

      const authorizedEnv = {
        ...env,
        WHATSAPP_DELIVERY_ENABLED: 'true',
        EVOLUTION_DELIVERY_HOMOLOGATED: 'true',
      };

      await assert.rejects(
        wa.saveWhatsAppActivation(
          db, activationActor, activationInput, authorizedEnv
        ),
        /Verifique a conexão novamente/
      );

      await tx.whatsAppConnection.update({
        where: { arenaId: activationActor.arenaId },
        data: {
          status: 'CONNECTED',
          providerVersion: '2.4.0',
          lastCheckedAt: new Date(Date.now() - 600000),
        },
      });

      await assert.rejects(
        wa.saveWhatsAppActivation(
          db, activationActor, activationInput, authorizedEnv
        ),
        /Verifique a conexão novamente/
      );

      await tx.whatsAppConnection.update({
        where: { arenaId: activationActor.arenaId },
        data: {
          lastCheckedAt: new Date(),
        },
      });

      const activated = await wa.saveWhatsAppActivation(
        db, activationActor, activationInput, authorizedEnv
      );

      assert.equal(activated.active, true);
      assert.equal(activated.automationEnabled, true);

      const activeConnection =
        await tx.whatsAppConnection.findUniqueOrThrow({
          where: { arenaId: activationActor.arenaId },
        });

      assert.ok(activeConnection.automationStartedAt);

      await assert.rejects(
        wa.saveWhatsAppActivation(
          db, activationActor, activationInput, authorizedEnv
        ),
        /Configuração alterada/
      );

      const historyClient = await tx.client.create({
        data: {
          arenaId: activationActor.arenaId,
          name: 'Cliente de histórico',
          phone: '83999995682',
        },
      });

      const historyConsent = await saveWhatsAppPreference(
        db, activationActor, historyClient.id, {
          expectedVersion: 0,
          action: 'GRANT',
          consentPhone: '+5583999995682',
          consentSource: 'Autorização sintética',
        }
      );

      await saveWhatsAppPreference(
        db, activationActor, historyClient.id, {
          expectedVersion: historyConsent.version,
          action: 'ENABLE',
        }
      );

      await wa.saveWhatsAppTemplate(
        db, activationActor, 'CREDIT_REMINDER', {
          expectedVersion: 0,
          providerName: 'lembrete_fiado',
          language: 'pt_BR',
          bodyParameters: ['CLIENT_NAME', 'CREDIT_BALANCE'],
          enabled: true,
        }
      );

      const historyDate = todayBrazil();

      const queueResult = await queue.enqueueWhatsAppMessage(
        tx, {
          arenaId: activationActor.arenaId,
          clientId: historyClient.id,
          sourceId: historyClient.id,
          kind: 'CREDIT_REMINDER',
          occurrenceDate: historyDate,
          scheduledAt: brazilScheduledAt(historyDate, 540),
        }
      );

      assert.equal(queueResult.queued, true);

      const history = await wa.listWhatsAppMessages(
        db, activationActor, {
          page: '1',
          status: 'PENDING',
          kind: 'CREDIT_REMINDER',
          clientId: historyClient.id,
        }
      );

      assert.equal(history.messages.length, 1);
      assert.equal(history.page, 1);
      assert.equal(history.hasMore, false);

      const historyMessage = history.messages[0];

      assert.equal(historyMessage.status, 'PENDING');
      assert.equal(historyMessage.recipientPhone, undefined);
      assert.equal(historyMessage.apiKeyCiphertext, undefined);
      assert.equal(
        historyMessage.recipientPhoneMasked,
        '+55 ••••• 5682'
      );

      const foreignHistory = await wa.listWhatsAppMessages(
        db, other, {
          clientId: historyClient.id,
        }
      );

      assert.equal(foreignHistory.messages.length, 0);

      await assert.rejects(
        wa.listWhatsAppMessages(db, activationActor, {
          page: '0',
        }),
        /Página inválida/
      );

      await assert.rejects(
        wa.listWhatsAppMessages(db, activationActor, {
          status: 'INVALID',
        }),
        /Situação inválida/
      );


      // RECONCILIAÇÃO DE WEBHOOKS

      {
        const receipts = await import(
          '../src/services/whatsappReceiptService.js'
        );

        const webhook = await import(
          '../src/utils/whatsappWebhook.js'
        );

        const webhookEnv = {
          ...authorizedEnv,
          WHATSAPP_WEBHOOK_ENABLED: 'true',
          EVOLUTION_WEBHOOK_HOMOLOGATED: 'true',
          WHATSAPP_WEBHOOK_SECRET:
            randomBytes(32).toString('base64'),
        };

        const token = webhook.deriveWhatsAppWebhookToken(
          activationActor.arenaId,
          webhookEnv
        );

        const receiptTime = new Date();

        const pending = await tx.whatsAppMessage.findUniqueOrThrow({
          where: { id: historyMessage.id },
        });

        async function processingFixture() {
          return tx.whatsAppMessage.create({
            data: {
              arenaId: pending.arenaId,
              connectionId: pending.connectionId,
              clientId: pending.clientId,
              templateId: pending.templateId,
              kind: pending.kind,
              sourceId: randomUUID(),
              occurrenceDate: pending.occurrenceDate,
              recipientPhone: pending.recipientPhone,
              templateName: pending.templateName,
              templateVersion: pending.templateVersion,
              language: pending.language,
              scheduledAt: pending.scheduledAt,
              status: 'PROCESSING',
              attemptCount: 1,
              leaseToken: randomUUID(),
              leaseExpiresAt: new Date(
                receiptTime.getTime() + 60000
              ),
            },
          });
        }

        const processing = await processingFixture();

        const event = {
          event: 'messages.update',
          instance: activeConnection.instanceName,
          data: {
            keyId: 'wamid.' + randomUUID(),
            remoteJid:
              pending.recipientPhone.slice(1) +
              '@s.whatsapp.net',
            fromMe: true,
            status: 'READ',
          },
        };

        async function receive(payload, extra = {}) {
          return receipts.receiveWhatsAppWebhook(
            db,
            activationActor.arenaId,
            token,
            payload,
            {
              env: webhookEnv,
              now: receiptTime,
              ...extra,
            }
          );
        }

        const receiptWhere = {
          arenaId: activationActor.arenaId,
          providerMessageId: event.data.keyId,
        };

        // Webhook desabilitado por padrão.

        await assert.rejects(
          receive(event, { env }),
          error => error.status === 404
        );

        // Token inválido.

        await assert.rejects(
          receipts.receiveWhatsAppWebhook(
            db,
            activationActor.arenaId,
            'a'.repeat(64),
            event,
            { env: webhookEnv }
          ),
          error => error.status === 401
        );

        // Identidade de outra arena.

        await assert.rejects(
          receive({
            ...event,
            instance: 'alla-' + other.arenaId,
          }),
          error => error.status === 400
        );

        assert.equal(
          await tx.whatsAppReceipt.count({
            where: receiptWhere,
          }),
          0
        );

        // Destinatário incorreto.

        const foreignPhone = await receive({
          ...event,
          data: {
            ...event.data,
            remoteJid: '5583988880000@s.whatsapp.net',
          },
        });

        assert.equal(foreignPhone.ignored, true);

        // Leitura chega antes da confirmação do envio.

        const early = await receive(event);

        assert.equal(early.recorded, true);

        const duplicate = await receive(event);

        assert.equal(duplicate.recorded, false);

        const storedReceipt =
          await tx.whatsAppReceipt.findFirstOrThrow({
            where: receiptWhere,
          });

        assert.equal(storedReceipt.processedAt, null);

        assert.equal(
          storedReceipt.recipientPhoneHash,
          webhook.whatsappPhoneHash(pending.recipientPhone)
        );

        const awaiting = await tx.whatsAppMessage.findUniqueOrThrow({
          where: { id: processing.id },
        });

        assert.equal(awaiting.status, 'PROCESSING');

        // Confirmação do envio reconcilia o recibo antecipado.

        const acceptedTime = new Date(
          receiptTime.getTime() + 1000
        );

        assert.equal(
          await queue.finishWhatsAppClaim(
            db,
            processing,
            {
              status: 'ACCEPTED',
              providerMessageId: event.data.keyId,
            },
            acceptedTime
          ),
          true
        );

        let reconciled =
          await tx.whatsAppMessage.findUniqueOrThrow({
            where: { id: processing.id },
          });

        assert.equal(reconciled.status, 'READ');
        assert.ok(reconciled.acceptedAt);
        assert.ok(reconciled.deliveredAt);
        assert.ok(reconciled.readAt);

        assert.equal(
          reconciled.providerMessageId,
          event.data.keyId
        );

        assert.equal(
          await tx.whatsAppReceipt.count({
            where: {
              ...receiptWhere,
              processedAt: { not: null },
            },
          }),
          1
        );

        // Entrega ou falha posterior não rebaixa leitura.

        for (const status of ['DELIVERED', 'FAILED']) {
          await receive({
            ...event,
            data: {
              ...event.data,
              status,
            },
          });
        }

        reconciled =
          await tx.whatsAppMessage.findUniqueOrThrow({
            where: { id: processing.id },
          });

        assert.equal(reconciled.status, 'READ');
        assert.equal(reconciled.lastErrorCode, null);

        // Falha reportada preserva o identificador externo.

        const second = await processingFixture();
        const secondId = 'wamid.' + randomUUID();

        await queue.finishWhatsAppClaim(
          db,
          second,
          {
            status: 'ACCEPTED',
            providerMessageId: secondId,
          },
          acceptedTime
        );

        await receive({
          ...event,
          data: {
            ...event.data,
            keyId: secondId,
            status: 'FAILED',
          },
        });

        const failed = await tx.whatsAppMessage.findUniqueOrThrow({
          where: { id: second.id },
        });

        assert.equal(failed.status, 'FAILED');
        assert.equal(failed.providerMessageId, secondId);
        assert.ok(failed.acceptedAt);

        assert.equal(
          failed.lastErrorCode,
          'PROVIDER_REPORTED_FAILURE'
        );

        // Uma confirmação positiva posterior prevalece.

        await receive({
          ...event,
          data: {
            ...event.data,
            keyId: secondId,
            status: 'DELIVERED',
          },
        });

        const delivered =
          await tx.whatsAppMessage.findUniqueOrThrow({
            where: { id: second.id },
          });

        assert.equal(delivered.status, 'DELIVERED');
        assert.equal(delivered.lastErrorCode, null);

        // Eventos desconhecidos não são vinculados
        // automaticamente a cobranças ou mensagens.

        const unknown = await receive({
          ...event,
          data: {
            ...event.data,
            keyId: 'wamid.' + randomUUID(),
          },
        });

        assert.equal(unknown.ignored, true);
      }


      // REENVIO MANUAL SEGURO

      {
        const retryTime = brazilScheduledAt(historyDate, 600);

        // Relógio sintético para não depender do horário
        // em que a suíte estiver sendo executada.

        await tx.whatsAppConnection.update({
          where: { arenaId: activationActor.arenaId },
          data: {
            automationStartedAt: new Date(
              retryTime.getTime() - 3600000
            ),
          },
        });

        const source = await tx.whatsAppMessage.findUniqueOrThrow({
          where: { id: historyMessage.id },
        });

        const retryMessage = await tx.whatsAppMessage.create({
          data: {
            arenaId: source.arenaId,
            connectionId: source.connectionId,
            clientId: source.clientId,
            templateId: source.templateId,
            sourceId: randomUUID(),
            kind: source.kind,
            occurrenceDate: source.occurrenceDate,
            recipientPhone: source.recipientPhone,
            templateName: source.templateName,
            templateVersion: source.templateVersion,
            language: source.language,
            scheduledAt: source.scheduledAt,
            status: 'FAILED',
            attemptCount: 3,
            lastErrorCode: 'PREPARATION_FAILED',
            createdAt: new Date(
              retryTime.getTime() - 60000
            ),
          },
        });

        const options = {
          env: authorizedEnv,
          now: retryTime,
        };

        const retryInput = {
          expectedAttemptCount: 3,
          reason: 'Falha temporária corrigida',
        };

        const retry = (input = retryInput, opts = options) =>
          wa.retryWhatsAppMessage(
            db,
            activationActor,
            retryMessage.id,
            input,
            opts
          );

        // Isolamento entre arenas.

        await assert.rejects(
          wa.retryWhatsAppMessage(
            db,
            other,
            retryMessage.id,
            retryInput,
            options
          ),
          /Mensagem não encontrada/
        );

        // Motivo obrigatório.

        await assert.rejects(
          retry({ ...retryInput, reason: '' }),
          /Solicitação de reenvio inválida/
        );

        // Proteção contra alteração concorrente.

        await assert.rejects(
          retry({
            ...retryInput,
            expectedAttemptCount: 2,
          }),
          /Mensagem alterada/
        );

        // Homologação obrigatória.

        await assert.rejects(
          retry(retryInput, { env, now: retryTime }),
          /ainda não homologado/
        );

        // Lembrete não pode ser enviado em outro dia.

        await assert.rejects(
          retry(retryInput, {
            ...options,
            now: new Date(
              retryTime.getTime() + 86400000
            ),
          }),
          /fora do período de envio/
        );

        const retryHistory = await wa.listWhatsAppMessages(
          db, activationActor, {
            status: 'FAILED',
            clientId: source.clientId,
          }
        );

        const candidate = retryHistory.messages.find(
          row => row.id === retryMessage.id
        );

        assert.equal(candidate.retryCandidate, true);
        assert.equal(candidate.providerMessageId, undefined);

        const retried = await retry();

        assert.equal(retried.status, 'RETRY_WAIT');
        assert.equal(retried.attemptCount, 3);

        const storedRetry =
          await tx.whatsAppMessage.findUniqueOrThrow({
            where: { id: retryMessage.id },
          });

        assert.equal(storedRetry.status, 'RETRY_WAIT');
        assert.equal(storedRetry.attemptCount, 3);

        assert.equal(
          storedRetry.nextAttemptAt.getTime(),
          retryTime.getTime()
        );

        // Solicitação duplicada não cria novo envio.

        await assert.rejects(
          retry(),
          /não elegível para reenvio/
        );

        assert.equal(await tx.auditEvent.count({
          where: {
            arenaId: activationActor.arenaId,
            entity: 'WhatsAppMessage',
            action: 'UPDATE',
          },
        }), 1);

        // Simula a quarta tentativa encerrada sem envio.

        await tx.whatsAppMessage.update({
          where: { id: retryMessage.id },
          data: {
            status: 'FAILED',
            attemptCount: 4,
            nextAttemptAt: null,
          },
        });

        await assert.rejects(
          retry({
            ...retryInput,
            expectedAttemptCount: 4,
          }),
          /não elegível para reenvio/
        );

        // Resultado desconhecido nunca é reenfileirado.

        await tx.whatsAppMessage.update({
          where: { id: retryMessage.id },
          data: {
            status: 'UNKNOWN',
            attemptCount: 3,
            lastErrorCode: 'DELIVERY_RESULT_UNKNOWN',
          },
        });

        await assert.rejects(
          retry(),
          /não elegível para reenvio/
        );

        // Falha reportada após aceite do provedor.

        await tx.whatsAppMessage.update({
          where: { id: retryMessage.id },
          data: {
            status: 'FAILED',
            providerMessageId: 'wamid.' + randomUUID(),
            acceptedAt: retryTime,
            lastErrorCode: 'PROVIDER_REPORTED_FAILURE',
          },
        });

        await assert.rejects(
          retry(),
          /não elegível para reenvio/
        );

        // Consentimento revogado antes da nova tentativa.

        await tx.whatsAppMessage.update({
          where: { id: retryMessage.id },
          data: {
            providerMessageId: null,
            acceptedAt: null,
            lastErrorCode: 'PREPARATION_FAILED',
          },
        });

        const currentPreference =
          await getWhatsAppPreference(
            db, activationActor, source.clientId
          );

        await saveWhatsAppPreference(
          db, activationActor, source.clientId, {
            expectedVersion: currentPreference.version,
            action: 'REVOKE',
            consentSource: 'Revogação sintética',
          }
        );

        await assert.rejects(
          retry(),
          /Cliente sem consentimento válido/
        );
      }

      const deactivated = await wa.saveWhatsAppActivation(
        db, activationActor, {
          expectedVersion: activated.version,
          active: false,
          automationEnabled: false,
        }, env
      );

      assert.equal(deactivated.active, false);
      assert.equal(deactivated.automationEnabled, false);

      const inactiveConnection =
        await tx.whatsAppConnection.findUniqueOrThrow({
          where: { arenaId: activationActor.arenaId },
        });

      assert.equal(
        inactiveConnection.automationStartedAt,
        null
      );

      const canceledHistory = await wa.listWhatsAppMessages(
        db, activationActor, {
          status: 'CANCELED',
          clientId: historyClient.id,
        }
      );

      assert.equal(canceledHistory.messages.length, 1);

      assert.equal(
        canceledHistory.messages[0].lastErrorCode,
        'AUTOMATION_DISABLED'
      );

      assert.equal(
        canceledHistory.messages[0].nextAttemptAt,
        null
      );

      }

      // Alteração cadastral não autoriza automaticamente
      // o envio para um novo telefone.

      await tx.client.update({
        where: { id: client.id },
        data: { phone: '83988881234' },
      });

      const changed = await getWhatsAppPreference(
        db, actor, client.id
      );

      assert.equal(changed.eligible, false);
      assert.equal(changed.needsReconsent, true);

      const revoked = await saveWhatsAppPreference(
        db, actor, client.id, {
          expectedVersion: changed.version,
          action: 'REVOKE',
          consentSource: 'Revogação sintética',
        }
      );

      assert.equal(revoked.consentStatus, 'REVOKED');
      assert.equal(revoked.enabled, false);
      assert.equal(revoked.eligible, false);

      // Garçom não administra WhatsApp.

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

      await tx.userPermission.create({
        data: {
          arenaId: actor.arenaId,
          userId: waiter.id,
          permission: 'whatsapp.read',
          allowed: true,
        },
      });

      await assert.rejects(
        getWhatsAppSettings(db, {
          arenaId: actor.arenaId,
          userId: waiter.id,
        }),
        /Acesso negado/
      );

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
