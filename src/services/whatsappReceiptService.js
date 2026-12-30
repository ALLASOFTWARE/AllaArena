import {
  isValidId,
} from '../validators/commonValidator.js';

import {
  verifyWhatsAppWebhookToken,
  parseEvolutionReceipt,
  whatsappPhoneHash,
} from '../utils/whatsappWebhook.js';

export class WhatsAppWebhookError extends Error {
  constructor(status) {
    super('Evento WhatsApp recusado');
    this.status = status;
  }
}

// Serializa o recebimento e a confirmação do envio
// utilizando o mesmo bloqueio por arena.

export async function withWhatsAppReceiptLock(
  db, arenaId, work
) {
  if (!isValidId(arenaId)) {
    throw new Error('Arena inválida');
  }

  const execute = async tx => {
    const arenas = await tx.$queryRaw`
      SELECT "id"
      FROM "Arena"
      WHERE "id" = ${arenaId}::uuid
      FOR UPDATE
    `;

    if (!arenas.length) return null;

    return work(tx);
  };

  return typeof db.$transaction === 'function'
    ? db.$transaction(execute, {
        isolationLevel: 'ReadCommitted',
      })
    : execute(db);
}

const latest = (...dates) => new Date(
  Math.max(...dates.filter(Boolean).map(d => d.getTime()))
);

export async function reconcileWhatsAppReceipts(
  tx, arenaId, messageId, now = new Date()
) {
  const message = await tx.whatsAppMessage.findFirst({
    where: {
      arenaId,
      id: messageId,
    },
  });

  if (
    !message?.providerMessageId ||
    !message.acceptedAt ||
    !['ACCEPTED', 'DELIVERED', 'READ', 'FAILED']
      .includes(message.status)
  ) {
    return false;
  }

  const where = {
    arenaId,
    connectionId: message.connectionId,
    providerMessageId: message.providerMessageId,
    recipientPhoneHash: whatsappPhoneHash(
      message.recipientPhone
    ),
  };

  const receipts = await tx.whatsAppReceipt.findMany({
    where,
  });

  if (!receipts.length) return false;

  const read = receipts.find(r => r.status === 'READ');

  const delivered = receipts.find(
    r => r.status === 'DELIVERED'
  );

  const failed = receipts.find(
    r => r.status === 'FAILED'
  );

  let data = null;

  // Leitura prevalece sobre entrega.
  // Entrega prevalece sobre falha.
  // Eventos antigos não rebaixam a situação.

  if (read && message.status !== 'READ') {
    const deliveredAt = message.deliveredAt ??
      latest(
        message.acceptedAt,
        delivered?.receivedAt ?? read.receivedAt
      );

    data = {
      status: 'READ',
      deliveredAt,
      readAt: latest(deliveredAt, read.receivedAt),
      lastErrorCode: null,
    };

  } else if (
    delivered &&
    ['ACCEPTED', 'FAILED'].includes(message.status)
  ) {
    data = {
      status: 'DELIVERED',
      deliveredAt: message.deliveredAt ??
        latest(message.acceptedAt, delivered.receivedAt),
      lastErrorCode: null,
    };

  } else if (
    failed &&
    message.status === 'ACCEPTED'
  ) {
    data = {
      status: 'FAILED',
      lastErrorCode: 'PROVIDER_REPORTED_FAILURE',
    };
  }

  if (data) {
    await tx.whatsAppMessage.updateMany({
      where: {
        id: message.id,
        arenaId,
        status: message.status,
        providerMessageId: message.providerMessageId,
      },
      data,
    });
  }

  await tx.whatsAppReceipt.updateMany({
    where: {
      ...where,
      processedAt: null,
    },
    data: {
      processedAt: latest(
        now,
        ...receipts.map(r => r.receivedAt)
      ),
    },
  });

  return Boolean(data);
}

export async function receiveWhatsAppWebhook(
  db,
  arenaId,
  token,
  payload,
  {
    env = process.env,
    now = new Date(),
  } = {}
) {
  if (
    env.WHATSAPP_WEBHOOK_ENABLED !== 'true' ||
    env.EVOLUTION_WEBHOOK_HOMOLOGATED !== 'true'
  ) {
    throw new WhatsAppWebhookError(404);
  }

  if (!verifyWhatsAppWebhookToken(arenaId, token, env)) {
    throw new WhatsAppWebhookError(401);
  }

  let receipt;

  try {
    receipt = parseEvolutionReceipt(arenaId, payload);
  } catch {
    throw new WhatsAppWebhookError(400);
  }

  const ignored = {
    recorded: false,
    ignored: true,
  };

  if (!receipt) return ignored;

  if (
    !(now instanceof Date) ||
    !Number.isFinite(now.getTime())
  ) {
    throw new Error('Data inválida');
  }

  // Telefone usado apenas para conferência.
  // O recibo armazena somente seu hash.

  const recipientPhone =
    '+' + payload.data.remoteJid.split('@')[0];

  return await withWhatsAppReceiptLock(
    db, arenaId, async tx => {
      const connection =
        await tx.whatsAppConnection.findUnique({
          where: { arenaId },
          select: {
            id: true,
            instanceName: true,
          },
        });

      if (
        !connection ||
        connection.instanceName !== payload.instance
      ) {
        return ignored;
      }

      const known = await tx.whatsAppMessage.findFirst({
        where: {
          arenaId,
          connectionId: connection.id,
          providerMessageId: receipt.providerMessageId,
        },
        select: {
          id: true,
          recipientPhone: true,
        },
      });

      if (
        known &&
        known.recipientPhone !== recipientPhone
      ) {
        return ignored;
      }

      if (!known) {
        // Aceita antecipadamente somente se houver
        // mensagem em processamento para o destinatário.

        const processing =
          await tx.whatsAppMessage.findFirst({
            where: {
              arenaId,
              connectionId: connection.id,
              recipientPhone,
              status: 'PROCESSING',
            },
            select: { id: true },
          });

        if (!processing) return ignored;
      }

      const inserted = await tx.whatsAppReceipt.createMany({
        data: [{
          ...receipt,
          arenaId,
          connectionId: connection.id,
          receivedAt: now,
        }],
        skipDuplicates: true,
      });

      if (known) {
        await reconcileWhatsAppReceipts(
          tx, arenaId, known.id, now
        );
      }

      return {
        recorded: inserted.count === 1,
        ignored: false,
      };
    }
  ) ?? ignored;
}
