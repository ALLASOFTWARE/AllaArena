import {
  isManualRetryCandidate,
} from '../utils/whatsappRetry.js';

import {
  todayBrazil as whatsappRetryToday,
} from '../utils/mensalidade.js';

import {
  withinWhatsAppWindow,
} from './whatsappQueueService.js';

import {
  parseNotificationPolicy,
} from '../utils/whatsappNotifications.js';

import {
  parseMonthlyReminderPolicy,
} from '../utils/whatsappMonthly.js';

import {
  templateParameters,
  parseTemplateKind,
  parseTemplateSettings,
} from '../validators/whatsappTemplateValidator.js';

import {
  checkEvolutionConnection,
} from './evolutionAdapter.js';

import {
  loadFinancialActor,
  withFinancialTransaction,
  auditFinancialOperation,
} from './financeiroAccessService.js';

import {
  requireOperationalSubscription,
} from './assinaturaService.js';

import {
  WhatsAppError,
  allowedEvolutionUrl,
  parseWhatsAppSettings,
  parseWhatsAppPreference,
  normalizeWhatsAppPhone,
  canReceiveWhatsApp,
  canReceiveWhatsAppBirthday,
} from '../validators/whatsappValidator.js';

import {
  encryptApiKey,
  decryptApiKey,
} from '../utils/whatsappCrypto.js';

import {
  isValidId,
} from '../validators/commonValidator.js';

function fail(status, message) {
  throw new WhatsAppError(status, message);
}

function authorize(context, permissions) {
  if (
    !['OWNER', 'ADMIN'].includes(context.user.role.kind) ||
    !permissions.every(p => context.permissions.includes(p))
  ) {
    fail(403, 'Acesso negado');
  }
}

function instanceName(arenaId) {
  return 'alla-' + arenaId.toLowerCase();
}

function settingsJSON(row, arenaId) {
  return {
    instanceName: row?.instanceName ?? instanceName(arenaId),
    baseUrl: row?.baseUrl ?? null,
    hasApiKey: Boolean(row?.apiKeyCiphertext),
    providerVersion: row?.providerVersion ?? null,

    status: row?.status ?? 'NOT_CONFIGURED',
    active: row?.active ?? false,
    automationEnabled: row?.automationEnabled ?? false,

    windowStartMinute: row?.windowStartMinute ?? 480,
    windowEndMinute: row?.windowEndMinute ?? 1080,
    defaultSendMinute: row?.defaultSendMinute ?? 540,
    creditWeekDay: row?.creditWeekDay ?? 1,
    reservationReminderDays: row?.reservationReminderDays ?? 1,
    automationStartedAt: row?.automationStartedAt ?? null,

    monthlyBeforeDays: row?.monthlyBeforeDays ?? 3,
    monthlyAfterDays: row?.monthlyAfterDays ?? 3,

    lastCheckedAt: row?.lastCheckedAt ?? null,
    version: row?.version ?? 0,
  };
}

function checkVersion(previous, expected) {
  if ((previous?.version ?? 0) !== expected) {
    fail(409, 'Configuração alterada. Atualize os dados');
  }
}

export async function getWhatsAppSettings(db, actor) {
  const context = await loadFinancialActor(
    db, actor, ['whatsapp.read']
  );

  authorize(context, ['whatsapp.read']);

  const row = await db.whatsAppConnection.findUnique({
    where: { arenaId: actor.arenaId },
  });

  return settingsJSON(row, actor.arenaId);
}

export async function saveWhatsAppSettings(
  db, actor, input, env = process.env
) {
  const data = parseWhatsAppSettings(input);

  return withFinancialTransaction(
    db,
    actor,
    ['whatsapp.manage'],
    async (tx, context) => {
      authorize(context, [
        'whatsapp.read',
        'whatsapp.manage',
      ]);

      await requireOperationalSubscription(
        tx, actor.arenaId
      );

      const previous = await tx.whatsAppConnection.findUnique({
        where: { arenaId: actor.arenaId },
      });

      checkVersion(previous, data.expectedVersion);

      const baseUrl = allowedEvolutionUrl(data.baseUrl, env);

      const name =
        previous?.instanceName ??
        instanceName(actor.arenaId);

      const changedCredentials =
        !previous ||
        previous.baseUrl !== baseUrl ||
        data.apiKey !== undefined;

      if (
        !data.apiKey &&
        (
          !previous?.apiKeyCiphertext ||
          previous.baseUrl !== baseUrl
        )
      ) {
        fail(400, 'Informe a API Key do servidor');
      }

      const binding = {
        arenaId: actor.arenaId.toLowerCase(),
        instanceName: name,
        baseUrl,
      };

      let ciphertext;

      try {
        if (data.apiKey !== undefined) {
          ciphertext = encryptApiKey(
            data.apiKey,
            env.WHATSAPP_ENCRYPTION_KEY,
            binding
          );
        } else {
          ciphertext = previous.apiKeyCiphertext;

          // Confirma que a credencial existente ainda
          // pode ser aberta com a chave configurada.
          decryptApiKey(
            ciphertext,
            env.WHATSAPP_ENCRYPTION_KEY,
            binding
          );
        }
      } catch {
        fail(503, 'Proteção de credenciais não configurada');
      }

      const values = {
        baseUrl,
        apiKeyCiphertext: ciphertext,

        windowStartMinute: data.windowStartMinute,
        windowEndMinute: data.windowEndMinute,
        defaultSendMinute: data.defaultSendMinute,

        ...(changedCredentials ? {
          status: 'DISCONNECTED',
          active: false,
          automationEnabled: false,
          automationStartedAt: null,
          providerVersion: null,
          lastCheckedAt: null,
        } : {}),
      };

      const row = previous
        ? await tx.whatsAppConnection.update({
            where: { arenaId: actor.arenaId },
            data: {
              ...values,
              version: { increment: 1 },
            },
          })
        : await tx.whatsAppConnection.create({
            data: {
              arenaId: actor.arenaId,
              instanceName: name,
              ...values,
            },
          });

      await auditFinancialOperation(
        tx,
        actor,
        previous ? 'UPDATE' : 'CREATE',
        'WhatsAppConnection',
        row.id,
        'Configuração da integração'
      );

      return settingsJSON(row, actor.arenaId);
    }
  );
}

function preferenceJSON(client, row) {
  const phone = normalizeWhatsAppPhone(client.phone);

  return {
    clientId: client.id,
    phone,
    enabled: row?.enabled ?? false,
    consentStatus: row?.consentStatus ?? 'NOT_RECORDED',
    consentPhone: row?.consentPhone ?? null,
    consentRecordedAt: row?.consentRecordedAt ?? null,
    consentSource: row?.consentSource ?? null,

    eligible: canReceiveWhatsApp(client, row),

    birthdayConsentStatus:
      row?.birthdayConsentStatus ?? 'NOT_RECORDED',

    birthdayConsentRecordedAt:
      row?.birthdayConsentRecordedAt ?? null,

    birthdayConsentSource:
      row?.birthdayConsentSource ?? null,

    birthdayEligible:
      canReceiveWhatsAppBirthday(client, row),

    needsReconsent: Boolean(
      (
        row?.consentStatus === 'GRANTED' &&
        row.consentPhone !== phone
      ) ||
      (
        row?.consentStatus === 'REVOKED' &&
        row.consentSource === 'Alteração do telefone cadastrado'
      )
    ),

    version: row?.version ?? 0,
  };
}

function scoped(arenaId, clientId) {
  return {
    arenaId_clientId: { arenaId, clientId },
  };
}

async function findClient(db, actor, clientId) {
  if (!isValidId(clientId)) {
    fail(404, 'Cliente não encontrado');
  }

  const client = await db.client.findUnique({
    where: {
      arenaId_id: {
        arenaId: actor.arenaId,
        id: clientId,
      },
    },

    select: {
      id: true,
      phone: true,
      active: true,
    },
  });

  if (!client) {
    fail(404, 'Cliente não encontrado');
  }

  return client;
}

export async function getWhatsAppPreference(
  db, actor, clientId
) {
  const context = await loadFinancialActor(
    db, actor, ['whatsapp.read']
  );

  authorize(context, [
    'whatsapp.read',
    'clients.read',
  ]);

  const client = await findClient(db, actor, clientId);

  const row = await db.whatsAppPreference.findUnique({
    where: scoped(actor.arenaId, clientId),
  });

  return preferenceJSON(client, row);
}

export async function saveWhatsAppPreference(
  db, actor, clientId, input
) {
  const data = parseWhatsAppPreference(input);

  if (!isValidId(clientId)) {
    fail(404, 'Cliente não encontrado');
  }

  return withFinancialTransaction(
    db,
    actor,
    ['whatsapp.manage'],
    async (tx, context) => {
      authorize(context, [
        'whatsapp.read',
        'whatsapp.manage',
        'clients.read',
        'clients.write',
      ]);

      // Permite retirar autorização mesmo quando
      // a assinatura não permite novas operações.
      if (['GRANT', 'ENABLE', 'BIRTHDAY_GRANT'].includes(data.action)) {
        await requireOperationalSubscription(
          tx, actor.arenaId
        );
      }

      await tx.$queryRaw`
        SELECT id
        FROM "Client"
        WHERE "arenaId" = ${actor.arenaId}::uuid
          AND id = ${clientId}::uuid
        FOR UPDATE
      `;

      const client = await findClient(tx, actor, clientId);
      const where = scoped(actor.arenaId, clientId);

      const previous = await tx.whatsAppPreference.findUnique({
        where,
      });

      checkVersion(previous, data.expectedVersion);

      let values;

      switch (data.action) {
        case 'GRANT': {
          const phone = normalizeWhatsAppPhone(client.phone);

          if (
            !client.active ||
            !phone ||
            phone !== data.consentPhone
          ) {
            fail(409, 'Telefone ou cadastro não autorizado');
          }

          values = {
            consentStatus: 'GRANTED',
            consentPhone: phone,
            consentRecordedAt: new Date(),
            consentSource: data.consentSource,

            // Registrar consentimento não ativa
            // automaticamente os lembretes.
            enabled: false,
          };

          break;
        }

        case 'REVOKE':
          values = {
            consentStatus: 'REVOKED',
            consentRecordedAt: new Date(),
            consentSource: data.consentSource,
            enabled: false,
          };

          break;

        case 'BIRTHDAY_GRANT': {
          const phone = normalizeWhatsAppPhone(client.phone);

          if (
            !client.active ||
            !phone ||
            phone !== data.consentPhone ||
            previous?.consentStatus !== 'GRANTED' ||
            previous.consentPhone !== phone
          ) {
            fail(409, 'Consentimento geral válido necessário');
          }

          values = {
            birthdayConsentStatus: 'GRANTED',
            birthdayConsentRecordedAt: new Date(),
            birthdayConsentSource: data.consentSource,
          };

          break;
        }

        case 'BIRTHDAY_REVOKE':
          values = {
            birthdayConsentStatus: 'REVOKED',
            birthdayConsentRecordedAt: new Date(),
            birthdayConsentSource: data.consentSource,
          };

          break;

        case 'ENABLE':
          if (!canReceiveWhatsApp(client, {
            ...previous,
            enabled: true,
          })) {
            fail(409, 'Consentimento válido necessário');
          }

          values = { enabled: true };
          break;

        case 'DISABLE':
          values = { enabled: false };
          break;
      }

      // Renovação ou revogação da autorização geral
      // exige nova autorização específica para aniversários.

      if (
        ['GRANT', 'REVOKE'].includes(data.action) &&
        previous?.birthdayConsentStatus === 'GRANTED'
      ) {
        values = {
          ...values,
          birthdayConsentStatus: 'REVOKED',
          birthdayConsentRecordedAt: new Date(),
          birthdayConsentSource:
            'Alteração da autorização geral',
        };
      }

      const row = previous
        ? await tx.whatsAppPreference.update({
            where,
            data: {
              ...values,
              updatedById: actor.userId,
              version: { increment: 1 },
            },
          })
        : await tx.whatsAppPreference.create({
            data: {
              arenaId: actor.arenaId,
              clientId,
              updatedById: actor.userId,
              ...values,
            },
          });

      await auditFinancialOperation(
        tx,
        actor,
        previous ? 'UPDATE' : 'CREATE',
        'WhatsAppPreference',
        clientId,
        data.action
      );

      return preferenceJSON(client, row);
    }
  );
}


export async function verifyWhatsAppConnection(
  db, actor, input, options = {}
) {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).length !== 1 ||
    !Object.hasOwn(input, 'expectedVersion') ||
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1
  ) {
    fail(400, 'Dados inválidos');
  }

  const snapshot = await withFinancialTransaction(
    db,
    actor,
    ['whatsapp.manage'],
    async (tx, context) => {
      authorize(context, [
        'whatsapp.read',
        'whatsapp.manage',
      ]);

      await requireOperationalSubscription(
        tx, actor.arenaId
      );

      const previous = await tx.whatsAppConnection.findUnique({
        where: { arenaId: actor.arenaId },
      });

      if (
        !previous?.apiKeyCiphertext ||
        !previous.baseUrl
      ) {
        fail(409, 'Configure a conexão primeiro');
      }

      checkVersion(previous, input.expectedVersion);

      const now = new Date();

      if (
        previous.lastCheckedAt &&
        now - previous.lastCheckedAt < 15000
      ) {
        fail(429, 'Aguarde antes de verificar novamente');
      }

      return tx.whatsAppConnection.update({
        where: { arenaId: actor.arenaId },
        data: {
          status: 'CONNECTING',
          lastCheckedAt: now,
          providerVersion: null,
          active: false,
          automationEnabled: false,
          automationStartedAt: null,
          version: { increment: 1 },
        },
      });
    }
  );

  // A comunicação externa ocorre fora da transação.

  const result = await checkEvolutionConnection(
    snapshot, options
  );

  return withFinancialTransaction(
    db,
    actor,
    ['whatsapp.manage'],
    async (tx, context) => {
      authorize(context, [
        'whatsapp.read',
        'whatsapp.manage',
      ]);

      await requireOperationalSubscription(
        tx, actor.arenaId
      );

      const previous = await tx.whatsAppConnection.findUnique({
        where: { arenaId: actor.arenaId },
      });

      // Descarta a resposta caso a configuração tenha
      // sido alterada durante a consulta externa.

      checkVersion(previous, snapshot.version);

      const row = await tx.whatsAppConnection.update({
        where: { arenaId: actor.arenaId },

        data: {
          status: result.status,
          providerVersion: result.providerVersion,
          lastCheckedAt: new Date(),

          // Verificar conexão não autoriza disparos.

          active: false,
          automationEnabled: false,
          automationStartedAt: null,

          version: { increment: 1 },
        },
      });

      await auditFinancialOperation(
        tx,
        actor,
        'UPDATE',
        'WhatsAppConnection',
        row.id,
        'Verificação da conexão: ' + result.status
      );

      return {
        settings: settingsJSON(row, actor.arenaId),
        reason: result.reason,
      };
    }
  );
}


function templateJSON(kind, row) {
  return {
    id: row?.id ?? null,
    kind,
    providerName: row?.providerName ?? null,
    language: row?.language ?? 'pt_BR',
    bodyParameters: row?.bodyParameters ?? [],
    supportedParameters: templateParameters[kind],
    enabled: row?.enabled ?? false,
    version: row?.version ?? 0,

    // Configuração local não comprova aprovação da Meta.
    providerApproval: 'NOT_VERIFIED',
  };
}

export async function listWhatsAppTemplates(db, actor) {
  const context = await loadFinancialActor(
    db, actor, ['whatsapp.read']
  );

  authorize(context, ['whatsapp.read']);

  const rows = await db.whatsAppTemplate.findMany({
    where: { arenaId: actor.arenaId },
  });

  const byKind = new Map(
    rows.map(row => [row.kind, row])
  );

  return Object.keys(templateParameters).map(kind =>
    templateJSON(kind, byKind.get(kind))
  );
}

export async function saveWhatsAppTemplate(
  db, actor, kind, input
) {
  kind = parseTemplateKind(kind);

  const { expectedVersion, ...values } =
    parseTemplateSettings(kind, input);

  return withFinancialTransaction(
    db,
    actor,
    ['whatsapp.manage'],
    async (tx, context) => {
      authorize(context, [
        'whatsapp.read',
        'whatsapp.manage',
      ]);

      if (values.enabled) {
        await requireOperationalSubscription(
          tx, actor.arenaId
        );
      }

      const where = {
        arenaId_kind: {
          arenaId: actor.arenaId,
          kind,
        },
      };

      const previous = await tx.whatsAppTemplate.findUnique({
        where,
      });

      checkVersion(previous, expectedVersion);

      const row = previous
        ? await tx.whatsAppTemplate.update({
            where,
            data: {
              ...values,
              version: { increment: 1 },
            },
          })
        : await tx.whatsAppTemplate.create({
            data: {
              arenaId: actor.arenaId,
              kind,
              ...values,
            },
          });

      await auditFinancialOperation(
        tx,
        actor,
        previous ? 'UPDATE' : 'CREATE',
        'WhatsAppTemplate',
        row.id,
        'Configuração de modelo de mensagem'
      );

      return templateJSON(kind, row);
    }
  );
}


export async function saveWhatsAppMonthlyPolicy(
  db, actor, input
) {
  const { expectedVersion, ...values } =
    parseMonthlyReminderPolicy(input);

  return withFinancialTransaction(
    db,
    actor,
    ['whatsapp.manage'],
    async (tx, context) => {
      authorize(context, [
        'whatsapp.read',
        'whatsapp.manage',
      ]);

      await requireOperationalSubscription(
        tx, actor.arenaId
      );

      const previous = await tx.whatsAppConnection.findUnique({
        where: { arenaId: actor.arenaId },
      });

      if (!previous) {
        fail(409, 'Configure a conexão primeiro');
      }

      checkVersion(previous, expectedVersion);

      const row = await tx.whatsAppConnection.update({
        where: { arenaId: actor.arenaId },
        data: {
          ...values,
          version: { increment: 1 },
        },
      });

      await auditFinancialOperation(
        tx,
        actor,
        'UPDATE',
        'WhatsAppConnection',
        row.id,
        'Configuração dos lembretes de mensalidade'
      );

      return settingsJSON(row, actor.arenaId);
    }
  );
}


export async function saveWhatsAppNotificationPolicy(
  db, actor, input
) {
  const { expectedVersion, ...values } =
    parseNotificationPolicy(input);

  return withFinancialTransaction(
    db,
    actor,
    ['whatsapp.manage'],
    async (tx, context) => {
      authorize(context, [
        'whatsapp.read',
        'whatsapp.manage',
      ]);

      await requireOperationalSubscription(
        tx, actor.arenaId
      );

      const previous = await tx.whatsAppConnection.findUnique({
        where: { arenaId: actor.arenaId },
      });

      if (!previous) {
        fail(409, 'Configure a conexão primeiro');
      }

      checkVersion(previous, expectedVersion);

      const row = await tx.whatsAppConnection.update({
        where: { arenaId: actor.arenaId },
        data: {
          ...values,
          version: { increment: 1 },
        },
      });

      await auditFinancialOperation(
        tx,
        actor,
        'UPDATE',
        'WhatsAppConnection',
        row.id,
        'Configuração das notificações do WhatsApp'
      );

      return settingsJSON(row, actor.arenaId);
    }
  );
}

export async function saveWhatsAppActivation(
  db, actor, input, env = process.env
) {
  const fields = [
    'expectedVersion',
    'active',
    'automationEnabled',
  ];

  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).length !== fields.length ||
    !fields.every(field => Object.hasOwn(input, field)) ||
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 0 ||
    input.expectedVersion >= 2147483647 ||
    typeof input.active !== 'boolean' ||
    typeof input.automationEnabled !== 'boolean' ||
    (input.automationEnabled && !input.active)
  ) {
    fail(400, 'Configuração de ativação inválida');
  }

  return withFinancialTransaction(
    db, actor, ['whatsapp.manage'],
    async (tx, context) => {
      authorize(context, [
        'whatsapp.read',
        'whatsapp.manage',
      ]);

      const previous = await tx.whatsAppConnection.findUnique({
        where: { arenaId: actor.arenaId },
      });

      if (!previous) {
        fail(409, 'Configure a conexão primeiro');
      }

      checkVersion(previous, input.expectedVersion);

      const now = new Date();

      if (input.active) {
        await requireOperationalSubscription(
          tx, actor.arenaId
        );

        if (
          env.WHATSAPP_DELIVERY_ENABLED !== 'true' ||
          env.EVOLUTION_DELIVERY_HOMOLOGATED !== 'true'
        ) {
          fail(409, 'Envio WhatsApp ainda não homologado');
        }

        if (
          previous.status !== 'CONNECTED' ||
          previous.providerVersion !== '2.4.0' ||
          !previous.lastCheckedAt ||
          previous.lastCheckedAt > now ||
          now.getTime() -
            previous.lastCheckedAt.getTime() > 300000
        ) {
          fail(409, 'Verifique a conexão novamente');
        }

        try {
          const baseUrl = allowedEvolutionUrl(
            previous.baseUrl, env
          );

          decryptApiKey(
            previous.apiKeyCiphertext,
            env.WHATSAPP_ENCRYPTION_KEY,
            {
              arenaId: actor.arenaId.toLowerCase(),
              instanceName: previous.instanceName,
              baseUrl,
            }
          );
        } catch {
          fail(409, 'Credenciais ou servidor inválidos');
        }
      }

      const row = await tx.whatsAppConnection.update({
        where: { arenaId: actor.arenaId },

        data: {
          active: input.active,
          automationEnabled: input.automationEnabled,

          automationStartedAt: input.automationEnabled
            ? (
                previous.automationEnabled
                  ? previous.automationStartedAt ?? now
                  : now
              )
            : null,

          version: { increment: 1 },
        },
      });

      // Desativar é permitido mesmo com assinatura suspensa.
      // Mensagens já em processamento não são reenviadas.

      if (!input.automationEnabled) {
        await tx.whatsAppMessage.updateMany({
          where: {
            arenaId: actor.arenaId,
            status: {
              in: ['PENDING', 'RETRY_WAIT'],
            },
          },

          data: {
            status: 'CANCELED',
            nextAttemptAt: null,
            lastErrorCode: 'AUTOMATION_DISABLED',
          },
        });
      }

      await auditFinancialOperation(
        tx,
        actor,
        'UPDATE',
        'WhatsAppConnection',
        row.id,
        input.automationEnabled
          ? 'Automação WhatsApp ativada'
          : 'Automação WhatsApp desativada'
      );

      return settingsJSON(row, actor.arenaId);
    }
  );
}

const messageStatuses = [
  'PENDING',
  'PROCESSING',
  'RETRY_WAIT',
  'ACCEPTED',
  'DELIVERED',
  'READ',
  'FAILED',
  'UNKNOWN',
  'CANCELED',
];

export async function listWhatsAppMessages(
  db, actor, input = {}
) {
  const context = await loadFinancialActor(
    db, actor, ['whatsapp.read']
  );

  authorize(context, [
    'whatsapp.read',
    'clients.read',
  ]);

  const fields = [
    'page',
    'status',
    'kind',
    'clientId',
  ];

  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some(
      key => !fields.includes(key)
    )
  ) {
    fail(400, 'Consulta inválida');
  }

  const rawPage = input.page ?? 1;

  if (
    !['string', 'number'].includes(typeof rawPage) ||
    !/^[1-9]\d{0,3}$/.test(String(rawPage))
  ) {
    fail(400, 'Página inválida');
  }

  const page = Number(rawPage);

  if (
    input.status !== undefined &&
    !messageStatuses.includes(input.status)
  ) {
    fail(400, 'Situação inválida');
  }

  if (input.kind !== undefined) {
    parseTemplateKind(input.kind);
  }

  if (
    input.clientId !== undefined &&
    !isValidId(input.clientId)
  ) {
    fail(400, 'Cliente inválido');
  }

  const rows = await db.whatsAppMessage.findMany({
    where: {
      arenaId: actor.arenaId,

      ...(input.status
        ? { status: input.status }
        : {}),

      ...(input.kind
        ? { kind: input.kind }
        : {}),

      ...(input.clientId
        ? { clientId: input.clientId }
        : {}),
    },

    select: {
      id: true,
      kind: true,
      status: true,
      sourceId: true,
      clientId: true,
      recipientPhone: true,
      providerMessageId: true,
      templateName: true,
      language: true,
      occurrenceDate: true,
      scheduledAt: true,
      nextAttemptAt: true,
      attemptCount: true,
      lastErrorCode: true,
      acceptedAt: true,
      deliveredAt: true,
      readAt: true,
      createdAt: true,

      client: {
        select: {
          id: true,
          name: true,
        },
      },
    },

    orderBy: [
      { createdAt: 'desc' },
      { id: 'desc' },
    ],

    skip: (page - 1) * 50,
    take: 51,
  });

  return {
    page,
    hasMore: rows.length > 50,

    messages: rows.slice(0, 50).map(row => {
      const {
        recipientPhone,
        providerMessageId,
        ...fields
      } = row;

      return {
        ...fields,
        retryCandidate: isManualRetryCandidate(row),
        recipientPhoneMasked:
          '+55 ••••• ' + recipientPhone.slice(-4),
      };
    }),
  };
}

export async function retryWhatsAppMessage(
  db, actor, messageId, input, {
    env = process.env,
    now = new Date(),
  } = {}
) {
  if (!isValidId(messageId)) {
    fail(404, 'Mensagem não encontrada');
  }

  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).length !== 2 ||
    !Object.hasOwn(input, 'expectedAttemptCount') ||
    !Object.hasOwn(input, 'reason') ||
    !Number.isInteger(input.expectedAttemptCount) ||
    input.expectedAttemptCount < 1 ||
    typeof input.reason !== 'string' ||
    input.reason.trim().length < 5 ||
    input.reason.trim().length > 300 ||
    /[\x00-\x1f\x7f]/.test(input.reason)
  ) {
    fail(400, 'Solicitação de reenvio inválida');
  }

  if (
    !(now instanceof Date) ||
    !Number.isFinite(now.getTime())
  ) {
    fail(400, 'Data inválida');
  }

  return withFinancialTransaction(
    db, actor, ['whatsapp.manage'],
    async (tx, context) => {
      authorize(context, [
        'whatsapp.manage',
        'whatsapp.read',
        'clients.read',
      ]);

      const message = await tx.whatsAppMessage.findFirst({
        where: {
          arenaId: actor.arenaId,
          id: messageId,
        },
        include: {
          connection: true,
          template: true,
          client: true,
        },
      });

      if (!message) {
        fail(404, 'Mensagem não encontrada');
      }

      if (
        message.attemptCount !== input.expectedAttemptCount
      ) {
        fail(409, 'Mensagem alterada. Atualize os dados');
      }

      if (!isManualRetryCandidate(message)) {
        fail(409, 'Mensagem não elegível para reenvio');
      }

      if (
        env.WHATSAPP_DELIVERY_ENABLED !== 'true' ||
        env.EVOLUTION_DELIVERY_HOMOLOGATED !== 'true'
      ) {
        fail(409, 'Envio WhatsApp ainda não homologado');
      }

      await requireOperationalSubscription(
        tx, actor.arenaId
      );

      const connection = message.connection;

      if (
        !connection.active ||
        !connection.automationEnabled ||
        connection.status !== 'CONNECTED' ||
        !connection.automationStartedAt ||
        connection.automationStartedAt > now ||
        message.createdAt < connection.automationStartedAt
      ) {
        fail(409, 'Automação WhatsApp indisponível');
      }

      if (
        whatsappRetryToday(now).getTime() !==
          message.occurrenceDate.getTime() ||
        message.scheduledAt > now ||
        !withinWhatsAppWindow(connection, now)
      ) {
        fail(409, 'Mensagem fora do período de envio');
      }

      const template = message.template;

      if (
        !template.enabled ||
        template.version !== message.templateVersion ||
        template.providerName !== message.templateName ||
        template.language !== message.language
      ) {
        fail(409, 'Modelo da mensagem foi alterado');
      }

      const preference =
        await tx.whatsAppPreference.findFirst({
          where: {
            arenaId: actor.arenaId,
            clientId: message.clientId,
          },
        });

      let phone = null;

      try {
        phone = normalizeWhatsAppPhone(
          message.client.phone
        );
      } catch {
        phone = null;
      }

      if (
        !message.client.active ||
        !preference?.enabled ||
        preference.consentStatus !== 'GRANTED' ||
        !preference.consentRecordedAt ||
        !phone ||
        phone !== preference.consentPhone ||
        phone !== message.recipientPhone ||
        (
          message.kind === 'BIRTHDAY' &&
          preference.birthdayConsentStatus !== 'GRANTED'
        )
      ) {
        fail(409, 'Cliente sem consentimento válido');
      }

      const result = await tx.whatsAppMessage.updateMany({
        where: {
          arenaId: actor.arenaId,
          id: message.id,
          status: 'FAILED',
          attemptCount: input.expectedAttemptCount,
          providerMessageId: null,
          acceptedAt: null,
          lastErrorCode: message.lastErrorCode,
        },
        data: {
          status: 'RETRY_WAIT',
          nextAttemptAt: now,
        },
      });

      if (result.count !== 1) {
        fail(409, 'Mensagem alterada. Atualize os dados');
      }

      await auditFinancialOperation(
        tx,
        actor,
        'UPDATE',
        'WhatsAppMessage',
        message.id,
        'Reenvio WhatsApp: ' + input.reason.trim()
      );

      // Somente recoloca na fila. O worker verifica
      // novamente a origem, consentimento e modelo.

      return {
        id: message.id,
        status: 'RETRY_WAIT',
        attemptCount: message.attemptCount,
        nextAttemptAt: now,
      };
    }
  );
}
