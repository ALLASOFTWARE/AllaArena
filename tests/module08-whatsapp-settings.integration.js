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
