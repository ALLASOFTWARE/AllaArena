import { randomUUID } from 'node:crypto';

import {
  parseChargeDate,
  parseChargeId,
} from '../validators/cobrancaValidator.js';

import {
  membershipInvoiceAt,
  todayBrazil,
} from '../utils/mensalidade.js';

import {
  canOperateSubscription,
} from './assinaturaService.js';

function civil(value) {
  return parseChargeDate(
    value instanceof Date
      ? value.toISOString().slice(0, 10)
      : value
  );
}

function month(value) {
  const date = civil(value);
  date.setUTCDate(1);
  return date;
}

export function pendingMembershipInvoices(
  member,
  today,
  occupied = [],
  limit = 12
) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new Error('Limite inválido');
  }

  if (member.canceledBeforeStart) return [];

  const day = civil(today);
  const first = civil(member.startsOn);

  if (first > day) return [];

  const through = month(
    member.endsOn && civil(member.endsOn) < day
      ? member.endsOn
      : day
  );

  const known = new Set(
    occupied.map(value => month(value).toISOString())
  );

  const result = [];

  for (
    let date = month(first);
    date <= through;
    date.setUTCMonth(date.getUTCMonth() + 1)
  ) {
    if (known.has(date.toISOString())) continue;

    const invoice = membershipInvoiceAt(
      member,
      date.toISOString().slice(0, 7)
    );

    if (invoice) result.push(invoice);

    if (result.length === limit) break;
  }

  return result;
}

// Uso interno. O chamador deve manter o bloqueio da arena.

export async function generateMembershipInvoices(
  tx,
  arenaId,
  memberId
) {
  const member = await tx.associationMember.findUnique({
    where: {
      arenaId_id: {
        arenaId,
        id: memberId,
      },
    },
    include: {
      group: {
        select: { name: true },
      },
    },
  });

  if (!member) return 0;

  const existing = await tx.chargeOrigin.findMany({
    where: {
      arenaId,
      kind: 'MEMBERSHIP',
      membershipId: memberId,
    },
    select: {
      membershipCompetenceDate: true,
    },
  });

  const invoices = pendingMembershipInvoices(
    member,
    todayBrazil(),
    existing.map(origin => origin.membershipCompetenceDate)
  );

  for (const invoice of invoices) {
    const origin = await tx.chargeOrigin.create({
      data: {
        arenaId,
        kind: 'MEMBERSHIP',
        membershipId: memberId,
        membershipCompetenceDate: invoice.competenceDate,
        operationKey: randomUUID(),
        createdById: null,
      },
    });

    const charge = await tx.charge.create({
      data: {
        arenaId,
        originId: origin.id,
        originKind: 'MEMBERSHIP',
        category: 'MEMBERSHIP',

        clientId: member.clientId,
        debtorKey: member.clientId,

        description: `Mensalidade - ${member.group.name}`,

        ...invoice,
      },
    });

    await tx.auditEvent.create({
      data: {
        arenaId,
        systemActor: 'MEMBERSHIP_RECURRENCE',
        action: 'CREATE',
        entity: 'Charge',
        entityId: charge.id,
        reason: 'Geração automática de mensalidade',
      },
    });
  }

  return invoices.length;
}

// Uso interno do servidor. Não expor diretamente na API.

export async function generateMembership(
  db,
  inputArenaId,
  inputMemberId
) {
  const arenaId = parseChargeId(inputArenaId);
  const memberId = parseChargeId(inputMemberId);

  return db.$transaction(async tx => {
    const [arena] = await tx.$queryRaw`
      SELECT "active"
      FROM "Arena"
      WHERE "id" = ${arenaId}::uuid
      FOR UPDATE
    `;

    if (!arena?.active) return 0;

    const subscription = await tx.subscription.findFirst({
      where: {
        arenaId,
        endedAt: null,
      },
      include: {
        version: true,
      },
    });

    if (!canOperateSubscription(subscription)) return 0;

    return generateMembershipInvoices(
      tx,
      arenaId,
      memberId
    );
  }, {
    isolationLevel: 'ReadCommitted',
    timeout: 30000,
    maxWait: 10000,
  });
}
