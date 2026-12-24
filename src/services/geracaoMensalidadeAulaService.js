import { randomUUID } from 'node:crypto';

import {
  parseChargeId,
} from '../validators/cobrancaValidator.js';

import { todayBrazil } from '../utils/mensalidade.js';

import {
  pendingMembershipInvoices,
} from './geracaoMensalidadeService.js';

import {
  canOperateSubscription,
} from './assinaturaService.js';

export function pendingLessonInvoices(
  enrollment,
  today,
  occupied = [],
  limit = 12
) {
  if (enrollment.billingKind !== 'MONTHLY') return [];

  return pendingMembershipInvoices(
    {
      startsOn: enrollment.startDate,
      endsOn: enrollment.endDate,
      monthlyAmount: enrollment.amount,
      firstMonthAmount: enrollment.firstMonthAmount,
      dueDay: enrollment.dueDay,
      canceledBeforeStart: enrollment.status === 'CANCELED',
    },
    today,
    occupied,
    limit
  );
}

// Uso interno: requer bloqueio transacional da arena.

export async function generateLessonInvoices(
  tx,
  arenaId,
  enrollmentId
) {
  const enrollment = await tx.lessonEnrollment.findUnique({
    where: {
      arenaId_id: {
        arenaId,
        id: enrollmentId,
      },
    },

    include: {
      lessonClass: {
        select: { name: true },
      },
    },
  });

  if (
    !enrollment ||
    enrollment.billingKind !== 'MONTHLY' ||
    enrollment.status === 'CANCELED'
  ) {
    return 0;
  }

  const existing = await tx.chargeOrigin.findMany({
    where: {
      arenaId,
      kind: 'LESSON_ENROLLMENT',
      lessonEnrollmentId: enrollmentId,
    },

    select: {
      lessonCompetenceDate: true,
    },
  });

  const invoices = pendingLessonInvoices(
    enrollment,
    todayBrazil(),
    existing.map(origin => origin.lessonCompetenceDate)
  );

  for (const invoice of invoices) {
    const origin = await tx.chargeOrigin.create({
      data: {
        arenaId,
        kind: 'LESSON_ENROLLMENT',
        lessonEnrollmentId: enrollmentId,
        lessonCompetenceDate: invoice.competenceDate,
        operationKey: randomUUID(),
        createdById: null,
      },
    });

    const charge = await tx.charge.create({
      data: {
        arenaId,
        originId: origin.id,
        originKind: 'LESSON_ENROLLMENT',
        category: 'TUITION',

        clientId: enrollment.clientId,
        debtorKey: enrollment.clientId,

        description:
          `Mensalidade de aula - ${enrollment.lessonClass.name}`,

        ...invoice,
      },
    });

    await tx.auditEvent.create({
      data: {
        arenaId,
        systemActor: 'LESSON_RECURRENCE',
        action: 'CREATE',
        entity: 'Charge',
        entityId: charge.id,
        reason: 'Geração automática de mensalidade de aula',
      },
    });
  }

  return invoices.length;
}

// Operação interna do servidor. Não expor como API pública.

export async function generateLessonEnrollment(
  db,
  inputArenaId,
  inputEnrollmentId
) {
  const arenaId = parseChargeId(inputArenaId);
  const enrollmentId = parseChargeId(inputEnrollmentId);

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

    return generateLessonInvoices(tx, arenaId, enrollmentId);

  }, {
    isolationLevel: 'ReadCommitted',
    timeout: 30000,
    maxWait: 10000,
  });
}
