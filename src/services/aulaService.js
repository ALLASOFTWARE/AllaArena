import { createHash as lessonPaymentHash } from 'node:crypto';

import {
  moneyToCents as lessonMoneyToCents,
  centsToMoney as lessonCentsToMoney,
} from '../validators/caixaValidator.js';

import {
  receivePaymentInTransaction,
} from './pagamentoService.js';

import {
  assertLessonScheduleAvailable,
  assertSlotsAvailable,
  lessonOccursOn,
  requireActiveCourt,
} from './agendaAvailability.js';

import {
  todayBrazil as scheduleToday,
} from '../utils/mensalidade.js';

import {
  chargeSelect,
  serializeCharge,
} from './cobrancaService.js';

import {
  loadFinancialActor,
  withFinancialTransaction,
  auditFinancialOperation,
} from './financeiroAccessService.js';

import { requireOperationalSubscription } from './assinaturaService.js';
import { isValidId } from '../validators/commonValidator.js';
import { paginationOptions, paginatedResult } from '../utils/pagination.js';

import { requireFiadoCapacity } from './fiadoService.js';

import * as v from '../validators/aulaValidator.js';

export class LessonError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function fail(status, message) {
  throw new LessonError(status, message);
}

function parse(fn, ...args) {
  try {
    return fn(...args);
  } catch (error) {
    fail(400, error.message);
  }
}

function scoped(actor, id) {
  return {
    arenaId_id: {
      arenaId: actor.arenaId,
      id,
    },
  };
}

function requireId(id) {
  if (!isValidId(id)) fail(404, 'Registro não encontrado');
}

function checkVersion(record, expectedVersion) {
  if (record.version !== expectedVersion) {
    fail(409, 'Registro alterado. Atualize os dados');
  }
}

async function write(db, actor, callback) {
  return withFinancialTransaction(
    db, actor, ['lessons.manage'],
    async (tx, context) => {
      if (!context.permissions.includes('lessons.read')) {
        fail(403, 'Acesso negado');
      }

      await requireOperationalSubscription(tx, actor.arenaId);

      return callback(tx, context);
    }
  );
}

const planSelect = {
  id: true,
  name: true,
  description: true,
  billingKind: true,
  amount: true,
  dueDay: true,
  active: true,
  version: true,
  createdAt: true,
  updatedAt: true,
};

const classSelect = {
  id: true,
  teacherId: true,
  name: true,
  modality: true,
  description: true,
  kind: true,
  capacity: true,
  active: true,
  version: true,
  createdAt: true,
  updatedAt: true,
  teacher: {
    select: {
      id: true,
      name: true,
      active: true,
    },
  },
};

function planJSON(row) {
  return {
    ...row,
    amount: row.amount.toFixed(2),
  };
}

function activeFilter(status) {
  return status === 'ALL' ? {} : {
    active: status === 'ACTIVE',
  };
}

async function uniquePlanName(tx, actor, name, id = null) {
  const row = await tx.lessonPlan.findFirst({
    where: {
      arenaId: actor.arenaId,
      name: { equals: name, mode: 'insensitive' },
      ...(id ? { id: { not: id } } : {}),
    },
    select: { id: true },
  });

  if (row) fail(409, 'Nome de plano já cadastrado');
}

async function requireTeacher(tx, actor, teacherId, active = true) {
  if (!teacherId) return;

  const teacher = await tx.teacher.findUnique({
    where: scoped(actor, teacherId),
    select: { id: true, active: true },
  });

  if (!teacher) fail(404, 'Professor não encontrado');

  if (active && !teacher.active) {
    fail(409, 'Professor inativo');
  }
}

// PLANOS

export async function listPlans(db, actor, input = {}) {
  await loadFinancialActor(db, actor, ['lessons.read']);

  const q = parse(v.parseLessonQuery, input);

  const rows = await db.lessonPlan.findMany({
    where: {
      arenaId: actor.arenaId,
      ...activeFilter(q.status),

      ...(q.search ? {
        name: { contains: q.search, mode: 'insensitive' },
      } : {}),

      ...(q.billingKind !== 'ALL' ? {
        billingKind: q.billingKind,
      } : {}),
    },
    select: planSelect,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    ...paginationOptions(q.page),
  });

  return paginatedResult(rows.map(planJSON), q.page, 'plans');
}

export async function createPlan(db, actor, input) {
  const data = parse(v.parseLessonPlan, input);

  return write(db, actor, async tx => {
    await uniquePlanName(tx, actor, data.name);

    const row = await tx.lessonPlan.create({
      data: { ...data, arenaId: actor.arenaId },
      select: planSelect,
    });

    await auditFinancialOperation(
      tx, actor, 'CREATE', 'LessonPlan', row.id
    );

    return planJSON(row);
  });
}

export async function updatePlan(db, actor, id, input) {
  requireId(id);

  const { expectedVersion, ...data } =
    parse(v.parseLessonPlan, input, true);

  return write(db, actor, async tx => {
    const previous = await tx.lessonPlan.findUnique({
      where: scoped(actor, id),
    });

    if (!previous) fail(404, 'Plano não encontrado');

    checkVersion(previous, expectedVersion);
    await uniquePlanName(tx, actor, data.name, id);

    const row = await tx.lessonPlan.update({
      where: scoped(actor, id),
      data: { ...data, version: { increment: 1 } },
      select: planSelect,
    });

    await auditFinancialOperation(
      tx, actor, 'UPDATE', 'LessonPlan', id
    );

    return planJSON(row);
  });
}

// TURMAS

export async function listClasses(db, actor, input = {}) {
  await loadFinancialActor(db, actor, ['lessons.read']);

  const q = parse(v.parseLessonQuery, input, true);

  const rows = await db.lessonClass.findMany({
    where: {
      arenaId: actor.arenaId,
      ...activeFilter(q.status),

      ...(q.teacherId ? { teacherId: q.teacherId } : {}),

      ...(q.kind !== 'ALL' ? { kind: q.kind } : {}),

      ...(q.search ? {
        OR: [
          { name: { contains: q.search, mode: 'insensitive' } },
          { modality: { contains: q.search, mode: 'insensitive' } },
        ],
      } : {}),
    },
    select: classSelect,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    ...paginationOptions(q.page),
  });

  return paginatedResult(rows, q.page, 'classes');
}

export async function createClass(db, actor, input) {
  const data = parse(v.parseLessonClass, input);

  return write(db, actor, async tx => {
    await requireTeacher(tx, actor, data.teacherId);

    const row = await tx.lessonClass.create({
      data: { ...data, arenaId: actor.arenaId },
      select: classSelect,
    });

    await auditFinancialOperation(
      tx, actor, 'CREATE', 'LessonClass', row.id
    );

    return row;
  });
}

export async function updateClass(db, actor, id, input) {
  requireId(id);

  const { expectedVersion, ...data } =
    parse(v.parseLessonClass, input, true);

  return write(db, actor, async tx => {
    const previous = await tx.lessonClass.findUnique({
      where: scoped(actor, id),
    });

    if (!previous) fail(404, 'Turma não encontrada');

    checkVersion(previous, expectedVersion);

    await requireTeacher(
      tx, actor, data.teacherId,
      data.active || data.teacherId !== previous.teacherId
    );

    await assertClassCapacityChange(tx, actor, id, data);

    if (
      !data.active ||
      !previous.active ||
      data.teacherId !== previous.teacherId
    ) {
      const schedules = await tx.lessonSchedule.findMany({
        where: {
          arenaId: actor.arenaId,
          lessonClassId: id,
          canceledBeforeStart: false,
          OR: [
            { endsOn: null },
            { endsOn: { gte: scheduleToday() } },
          ],
        },
      });

      if (!data.active && schedules.length) {
        fail(409, 'Turma possui horários vigentes ou futuros');
      }

      if (data.active) {
        for (const schedule of schedules) {
          await assertLessonScheduleAvailable(
            tx,
            actor.arenaId,
            schedule,
            data.teacherId,
            schedule.id
          );
        }
      }
    }

    const row = await tx.lessonClass.update({
      where: scoped(actor, id),
      data: { ...data, version: { increment: 1 } },
      select: classSelect,
    });

    await auditFinancialOperation(
      tx, actor, 'UPDATE', 'LessonClass', id
    );

    return row;
  });
}


// MATRÍCULAS

const enrollmentSelect = {
  id: true,
  clientId: true,
  lessonClassId: true,
  lessonPlanId: true,
  billingKind: true,
  amount: true,
  firstMonthAmount: true,
  dueDay: true,
  startDate: true,
  endDate: true,
  canceledAt: true,
  status: true,
  version: true,
  createdAt: true,
  updatedAt: true,

  client: {
    select: {
      id: true,
      name: true,
      active: true,
    },
  },

  lessonClass: {
    select: {
      id: true,
      name: true,
      modality: true,
      kind: true,
      capacity: true,
      active: true,
    },
  },

  lessonPlan: {
    select: {
      id: true,
      name: true,
      active: true,
    },
  },
};

const DAY_MS = 24 * 60 * 60 * 1000;

function enrollmentToday() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date())
      .map(p => [p.type, p.value])
  );

  return new Date(
    `${parts.year}-${parts.month}-${parts.day}T00:00:00.000Z`
  );
}

function enrollmentJSON(row, today) {
  const canceled = row.status === 'CANCELED';
  const ended = !!row.endDate && row.endDate < today;

  return {
    ...row,
    amount: row.amount.toFixed(2),
    firstMonthAmount:
      row.firstMonthAmount?.toFixed(2) ?? null,
    startDate: row.startDate.toISOString().slice(0, 10),
    endDate: row.endDate?.toISOString().slice(0, 10) ?? null,
    status: canceled ? 'CANCELED' : ended ? 'ENDED' : 'ACTIVE',

    scheduledStart:
      !canceled && !ended && row.startDate > today,

    scheduledEnd:
      !canceled && !ended && row.endDate !== null,
  };
}

function enrollmentStatusFilter(status, today) {
  if (status === 'ALL') return {};

  if (status === 'CANCELED') {
    return { status: 'CANCELED' };
  }

  if (status === 'ENDED') {
    return {
      status: { not: 'CANCELED' },
      endDate: { lt: today },
    };
  }

  return {
    status: { not: 'CANCELED' },

    OR: [
      { endDate: null },
      { endDate: { gte: today } },
    ],
  };
}

function enrollmentOverlap(
  actor,
  lessonClassId,
  startDate,
  endDate = null,
  excludeId = null
) {
  return {
    arenaId: actor.arenaId,
    lessonClassId,
    status: { not: 'CANCELED' },

    ...(excludeId ? {
      id: { not: excludeId },
    } : {}),

    ...(endDate ? {
      startDate: { lte: endDate },
    } : {}),

    OR: [
      { endDate: null },
      { endDate: { gte: startDate } },
    ],
  };
}

// Calcula a maior ocupação simultânea dentro de um período.
// Datas finais são inclusivas.

function maximumOccupancy(rows, startDate, endDate = null) {
  const events = new Map();

  const from = startDate.getTime();
  const to = endDate?.getTime() ?? Infinity;

  function event(time, delta) {
    events.set(time, (events.get(time) ?? 0) + delta);
  }

  for (const row of rows) {
    const start = Math.max(from, row.startDate.getTime());

    const end = Math.min(
      to,
      row.endDate?.getTime() ?? Infinity
    );

    if (start > end) continue;

    event(start, 1);

    if (Number.isFinite(end)) {
      event(end + DAY_MS, -1);
    }
  }

  let occupancy = 0;
  let maximum = 0;

  for (const time of [...events.keys()].sort((a, b) => a - b)) {
    occupancy += events.get(time);
    maximum = Math.max(maximum, occupancy);
  }

  return maximum;
}

async function assertEnrollmentAvailability(
  tx,
  actor,
  lessonClass,
  clientId,
  startDate,
  endDate = null,
  excludeId = null
) {
  const where = enrollmentOverlap(
    actor,
    lessonClass.id,
    startDate,
    endDate,
    excludeId
  );

  const duplicate = await tx.lessonEnrollment.findFirst({
    where: {
      ...where,
      clientId,
    },
    select: { id: true },
  });

  if (duplicate) {
    fail(409, 'Cliente já possui matrícula nesse período da turma');
  }

  if (lessonClass.capacity === null) return;

  const rows = await tx.lessonEnrollment.findMany({
    where,
    select: {
      startDate: true,
      endDate: true,
    },
  });

  if (
    maximumOccupancy(rows, startDate, endDate) >=
    lessonClass.capacity
  ) {
    fail(409, 'Turma sem vagas no período informado');
  }
}

async function assertClassCapacityChange(tx, actor, id, data) {
  if (data.active && data.capacity === null) return;

  const today = enrollmentToday();

  const rows = await tx.lessonEnrollment.findMany({
    where: enrollmentOverlap(actor, id, today),

    select: {
      startDate: true,
      endDate: true,
    },
  });

  if (!data.active && rows.length > 0) {
    fail(409, 'Turma possui matrículas vigentes ou futuras');
  }

  if (
    data.capacity !== null &&
    maximumOccupancy(rows, today) > data.capacity
  ) {
    fail(409, 'Capacidade inferior à ocupação da turma');
  }
}

export async function listEnrollments(db, actor, input = {}) {
  await loadFinancialActor(db, actor, ['lessons.read']);

  const q = parse(v.parseEnrollmentQuery, input);
  const today = enrollmentToday();

  const rows = await db.lessonEnrollment.findMany({
    where: {
      arenaId: actor.arenaId,

      ...enrollmentStatusFilter(q.status, today),

      ...(q.clientId ? {
        clientId: q.clientId,
      } : {}),

      ...(q.lessonClassId ? {
        lessonClassId: q.lessonClassId,
      } : {}),

      ...(q.lessonPlanId ? {
        lessonPlanId: q.lessonPlanId,
      } : {}),

      ...(q.search ? {
        AND: [{
          OR: [
            {
              client: {
                name: {
                  contains: q.search,
                  mode: 'insensitive',
                },
              },
            },
            {
              lessonClass: {
                name: {
                  contains: q.search,
                  mode: 'insensitive',
                },
              },
            },
            {
              lessonPlan: {
                name: {
                  contains: q.search,
                  mode: 'insensitive',
                },
              },
            },
          ],
        }],
      } : {}),
    },

    select: enrollmentSelect,

    orderBy: [
      { startDate: 'desc' },
      { id: 'desc' },
    ],

    ...paginationOptions(q.page),
  });

  return paginatedResult(
    rows.map(row => enrollmentJSON(row, today)),
    q.page,
    'enrollments'
  );
}

export async function getEnrollment(db, actor, id) {
  requireId(id);

  await loadFinancialActor(db, actor, ['lessons.read']);

  const row = await db.lessonEnrollment.findUnique({
    where: scoped(actor, id),
    select: enrollmentSelect,
  });

  if (!row) fail(404, 'Matrícula não encontrada');

  return enrollmentJSON(row, enrollmentToday());
}

export async function createEnrollment(db, actor, input) {
  const data = parse(v.parseEnrollmentCreate, input);

  return write(db, actor, async tx => {
    const client = await tx.client.findUnique({
      where: scoped(actor, data.clientId),
      select: { id: true, active: true },
    });

    if (!client) fail(404, 'Cliente não encontrado');
    if (!client.active) fail(409, 'Cliente inativo');

    const lessonClass = await tx.lessonClass.findUnique({
      where: scoped(actor, data.lessonClassId),
      select: { id: true, active: true, capacity: true },
    });

    if (!lessonClass) fail(404, 'Turma não encontrada');
    if (!lessonClass.active) fail(409, 'Turma inativa');

    const plan = await tx.lessonPlan.findUnique({
      where: scoped(actor, data.lessonPlanId),

      select: {
        id: true,
        billingKind: true,
        amount: true,
        dueDay: true,
        active: true,
      },
    });

    if (!plan) fail(404, 'Plano não encontrado');
    if (!plan.active) fail(409, 'Plano inativo');

    const amount = data.amount ?? plan.amount.toFixed(2);

    let dueDay = null;

    if (plan.billingKind === 'MONTHLY') {
      dueDay = data.dueDay === undefined
        ? plan.dueDay
        : data.dueDay;

      if (dueDay === null) {
        fail(400, 'Informe o vencimento mensal');
      }
    } else if (data.dueDay != null) {
      fail(400, 'Plano por aula não possui vencimento mensal');
    }

    if (
      plan.billingKind !== 'MONTHLY' &&
      data.firstMonthAmount != null
    ) {
      fail(400, 'Plano por aula não possui primeira mensalidade');
    }

    await assertEnrollmentAvailability(
      tx,
      actor,
      lessonClass,
      client.id,
      data.startDate
    );

    const row = await tx.lessonEnrollment.create({
      data: {
        arenaId: actor.arenaId,
        clientId: client.id,
        lessonClassId: lessonClass.id,
        lessonPlanId: plan.id,
        billingKind: plan.billingKind,
        amount,
        firstMonthAmount: data.firstMonthAmount,
        dueDay,
        startDate: data.startDate,
      },

      select: enrollmentSelect,
    });

    await auditFinancialOperation(
      tx, actor, 'CREATE', 'LessonEnrollment', row.id
    );

    return enrollmentJSON(row, enrollmentToday());
  });
}

export async function endEnrollment(db, actor, id, input) {
  requireId(id);

  const data = parse(v.parseEnrollmentEnd, input);

  return write(db, actor, async tx => {
    const previous = await tx.lessonEnrollment.findUnique({
      where: scoped(actor, id),
    });

    if (!previous) fail(404, 'Matrícula não encontrada');

    checkVersion(previous, data.expectedVersion);

    const today = enrollmentToday();

    if (
      previous.status === 'CANCELED' ||
      (previous.endDate && previous.endDate < today)
    ) {
      fail(409, 'Matrícula encerrada ou cancelada');
    }

    if (data.endDate < today) {
      fail(409, 'Não é possível encerrar com data retroativa');
    }

    const cancelBeforeStart =
      data.endDate < previous.startDate;

    // Se houver ampliação do período previamente agendado,
    // valida novamente a parte adicional da vigência.

    if (
      !cancelBeforeStart &&
      previous.endDate &&
      data.endDate > previous.endDate
    ) {
      const lessonClass = await tx.lessonClass.findUnique({
        where: scoped(actor, previous.lessonClassId),
        select: { id: true, active: true, capacity: true },
      });

      if (!lessonClass || !lessonClass.active) {
        fail(409, 'Turma inativa');
      }

      await assertEnrollmentAvailability(
        tx,
        actor,
        lessonClass,
        previous.clientId,
        new Date(previous.endDate.getTime() + DAY_MS),
        data.endDate,
        id
      );
    }

    const row = await tx.lessonEnrollment.update({
      where: scoped(actor, id),

      data: cancelBeforeStart
        ? {
            status: 'CANCELED',
            endDate: null,
            canceledAt: new Date(),
            version: { increment: 1 },
          }
        : {
            status: 'ACTIVE',
            endDate: data.endDate,
            version: { increment: 1 },
          },

      select: enrollmentSelect,
    });

    await auditFinancialOperation(
      tx,
      actor,
      cancelBeforeStart ? 'CANCEL' : 'UPDATE',
      'LessonEnrollment',
      id
    );

    return enrollmentJSON(row, today);
  });
}


// FINANCEIRO DAS MATRÍCULAS


// COBRANÇA POR AULA AVULSA

function requireRealizedLesson(date, startMinute) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());

  const fields = Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );

  const today = new Date(
    `${fields.year}-${fields.month}-${fields.day}T00:00:00.000Z`
  );

  const minute =
    Number(fields.hour) * 60 + Number(fields.minute);

  if (
    date > today ||
    (date.getTime() === today.getTime() && startMinute > minute)
  ) {
    fail(409, 'Não é possível cobrar uma aula futura');
  }
}

async function receiveLessonSessionPayment(
  tx, actor, charge, payment, paymentKey
) {
  const amount = charge.amount.toFixed(2);
  const total = lessonMoneyToCents(amount);
  const tendered = lessonMoneyToCents(payment.tenderedAmount);

  if (tendered < total) {
    fail(400, 'O recebimento imediato deve quitar o valor integral da aula');
  }

  if (payment.method !== 'CASH' && tendered !== total) {
    fail(400, 'Troco permitido somente em dinheiro');
  }

  try {
    await receivePaymentInTransaction(tx, actor, {
      sessionId: payment.sessionId,
      method: payment.method,
      amount,
      tenderedAmount: payment.tenderedAmount,
      changeAmount: lessonCentsToMoney(tendered - total),
      operationKey: paymentKey,
      allocations: [
        { chargeId: charge.id, amount },
      ],
    });
  } catch (error) {
    if (error.message === 'Acesso negado') {
      fail(403, error.message);
    }

    if ([
      'Caixa aberto não encontrado',
      'Caixa pertence a outro operador',
      'Chave de operação já utilizada',
      'Cobrança cancelada',
      'Valor excede saldo da cobrança',
    ].includes(error.message)) {
      fail(409, error.message);
    }

    throw error;
  }

  const updated = await tx.charge.findUniqueOrThrow({
    where: scoped(actor, charge.id),
    select: chargeSelect,
  });

  return serializeCharge(updated);
}

export async function createLessonSessionCharge(
  db, actor, enrollmentId, input
) {
  requireId(enrollmentId);
  enrollmentId = enrollmentId.toLowerCase();

  const data = parse(v.parseLessonSessionCharge, input);

  return write(db, actor, async (tx, context) => {
    if (
      !context.permissions.includes('charges.read') ||
      !context.permissions.includes('charges.create')
    ) {
      fail(403, 'Acesso negado');
    }

    if (
      data.payment &&
      !context.permissions.includes('payments.receive')
    ) {
      fail(403, 'Acesso negado');
    }

    const paymentKey = 'lesson_session_' +
      lessonPaymentHash('sha256')
        .update(data.operationKey)
        .digest('hex');

    // Repetição segura da mesma operação.

    const previous = await tx.chargeOrigin.findUnique({
      where: {
        arenaId_operationKey: {
          arenaId: actor.arenaId,
          operationKey: data.operationKey,
        },
      },

      select: {
        kind: true,
        createdById: true,
        lessonEnrollmentId: true,
        lessonSessionDate: true,
        lessonStartMinute: true,
        charges: {
          select: chargeSelect,
        },
      },
    });

    if (previous) {
      const charge = previous.charges[0];

      const sameOperation =
        previous.kind === 'LESSON_SESSION' &&
        previous.createdById === actor.userId &&
        previous.lessonEnrollmentId === enrollmentId &&
        previous.lessonSessionDate?.getTime() ===
          data.lessonDate.getTime() &&
        previous.lessonStartMinute === data.startMinute &&
        previous.charges.length === 1 &&
        charge.dueDate?.getTime() === data.dueDate.getTime();

      if (!sameOperation) {
        fail(409, 'Chave de operação já utilizada');
      }

      const recorded = await tx.payment.findFirst({
        where: {
          arenaId: actor.arenaId,
          operationKey: paymentKey,
          allocations: {
            some: { chargeId: charge.id },
          },
        },
        select: { id: true },
      });

      if (Boolean(recorded) !== Boolean(data.payment)) {
        fail(409, 'Chave de operação já utilizada');
      }

      if (data.payment) {
        return receiveLessonSessionPayment(
          tx, actor, charge, data.payment, paymentKey
        );
      }

      return serializeCharge(charge);
    }

    const enrollment = await tx.lessonEnrollment.findUnique({
      where: scoped(actor, enrollmentId),

      include: {
        lessonClass: {
          select: { name: true },
        },
      },
    });

    if (!enrollment) {
      fail(404, 'Matrícula não encontrada');
    }

    if (enrollment.billingKind !== 'PER_CLASS') {
      fail(409, 'A matrícula não possui cobrança por aula');
    }

    requireRealizedLesson(
      data.lessonDate, data.startMinute
    );

    if (
      enrollment.status === 'CANCELED' ||
      data.lessonDate < enrollment.startDate ||
      (
        enrollment.endDate &&
        data.lessonDate > enrollment.endDate
      )
    ) {
      fail(409, 'Aula fora da vigência da matrícula');
    }

    const duplicate = await tx.chargeOrigin.findFirst({
      where: {
        arenaId: actor.arenaId,
        kind: 'LESSON_SESSION',
        lessonEnrollmentId: enrollmentId,
        lessonSessionDate: data.lessonDate,
        lessonStartMinute: data.startMinute,
      },

      select: { id: true },
    });

    if (duplicate) {
      fail(409, 'Esta aula já possui cobrança cadastrada');
    }

    const amount = enrollment.amount.toFixed(2);

    // Somente o pagamento integral e imediato dispensa
    // a validação de limite de fiado.

    if (data.payment) {
      const [client] = await tx.$queryRaw`
        SELECT "active"
        FROM "Client"
        WHERE "arenaId" = ${actor.arenaId}::uuid
          AND "id" = ${enrollment.clientId}::uuid
        FOR UPDATE
      `;

      if (!client) fail(404, 'Cliente não encontrado');
      if (!client.active) fail(409, 'Cliente inativo');
    } else {
      try {
        await requireFiadoCapacity(tx, {
          arenaId: actor.arenaId,
          clientId: enrollment.clientId,
          amount,
        });
      } catch (error) {
        if (error.message === 'Cliente não encontrado') {
          fail(404, error.message);
        }

        if ([
          'Cliente inativo',
          'Limite de fiado excedido',
        ].includes(error.message)) {
          fail(409, error.message);
        }

        throw error;
      }
    }

    const origin = await tx.chargeOrigin.create({
      data: {
        arenaId: actor.arenaId,
        kind: 'LESSON_SESSION',
        operationKey: data.operationKey,
        createdById: actor.userId,
        lessonEnrollmentId: enrollmentId,
        lessonSessionDate: data.lessonDate,
        lessonStartMinute: data.startMinute,
      },
    });

    const time =
      String(Math.floor(data.startMinute / 60)).padStart(2, '0') +
      ':' +
      String(data.startMinute % 60).padStart(2, '0');

    const charge = await tx.charge.create({
      data: {
        arenaId: actor.arenaId,
        originId: origin.id,
        originKind: 'LESSON_SESSION',
        category: 'LESSON',

        clientId: enrollment.clientId,
        debtorKey: enrollment.clientId,

        installment: 1,
        description:
          'Aula avulsa - ' + enrollment.lessonClass.name +
          ' - ' + time,

        amount,
        competenceDate: data.lessonDate,
        dueDate: data.dueDate,
      },

      select: chargeSelect,
    });

    await auditFinancialOperation(
      tx, actor, 'CREATE', 'Charge', charge.id
    );

    if (data.payment) {
      return receiveLessonSessionPayment(
        tx, actor, charge, data.payment, paymentKey
      );
    }

    return serializeCharge(charge);
  });
}

export async function listEnrollmentCharges(
  db,
  actor,
  enrollmentId,
  input = {}
) {
  requireId(enrollmentId);

  const context = await loadFinancialActor(
    db, actor, ['lessons.read']
  );

  if (!context.permissions.includes('charges.read')) {
    fail(403, 'Acesso negado');
  }

  const { page } = parse(
    v.parseEnrollmentChargeQuery,
    input
  );

  const enrollment = await db.lessonEnrollment.findUnique({
    where: scoped(actor, enrollmentId),
    select: { id: true, billingKind: true },
  });

  if (!enrollment) {
    fail(404, 'Matrícula não encontrada');
  }

  const rows = await db.charge.findMany({
    where: {
      arenaId: actor.arenaId,
      originKind: enrollment.billingKind === 'PER_CLASS'
        ? 'LESSON_SESSION'
        : 'LESSON_ENROLLMENT',

      origin: {
        lessonEnrollmentId: enrollmentId,
      },
    },

    select: chargeSelect,

    orderBy: [
      { competenceDate: 'desc' },
      { id: 'desc' },
    ],

    ...paginationOptions(page),
  });

  return paginatedResult(
    rows.map(row => serializeCharge(row)),
    page,
    'charges'
  );
}

export async function cancelLessonCharge(
  db,
  actor,
  enrollmentId,
  chargeId,
  input
) {
  requireId(enrollmentId);
  requireId(chargeId);

  const data = parse(v.parseLessonChargeCancellation, input);

  return write(db, actor, async tx => {
    const context = await loadFinancialActor(
      tx, actor, ['charges.cancel']
    );

    if (!context.permissions.includes('charges.read')) {
      fail(403, 'Acesso negado');
    }

    const charge = await tx.charge.findFirst({
      where: {
        id: chargeId,
        arenaId: actor.arenaId,
        originKind: {
          in: ['LESSON_ENROLLMENT', 'LESSON_SESSION'],
        },

        origin: {
          lessonEnrollmentId: enrollmentId,
        },
      },
    });

    if (!charge) {
      fail(404, 'Cobrança de aula não encontrada');
    }

    const label = charge.originKind === 'LESSON_ENROLLMENT'
      ? 'Mensalidade'
      : 'Cobrança de aula';

    const where = scoped(actor, chargeId);

    if (charge.status === 'CANCELED') {
      if (
        charge.cancelKey === data.cancelKey &&
        charge.canceledById === actor.userId &&
        charge.cancelReason === data.cancelReason
      ) {
        return serializeCharge(
          await tx.charge.findUniqueOrThrow({
            where,
            select: chargeSelect,
          })
        );
      }

      fail(409, label + ' já cancelada');
    }

    if (charge.version !== data.expectedVersion) {
      fail(409, label + ' alterada. Atualize os dados');
    }

    if (
      await tx.charge.findUnique({
        where: {
          arenaId_cancelKey: {
            arenaId: actor.arenaId,
            cancelKey: data.cancelKey,
          },
        },
        select: { id: true },
      })
    ) {
      fail(409, 'Chave de operação já utilizada');
    }

    if (
      await tx.paymentAllocation.count({
        where: {
          arenaId: actor.arenaId,
          chargeId,
        },
      })
    ) {
      fail(
        409,
        label + ' com histórico de recebimentos não pode ser cancelada'
      );
    }

    const row = await tx.charge.update({
      where,

      data: {
        status: 'CANCELED',
        version: { increment: 1 },
        canceledAt: new Date(),
        canceledById: actor.userId,
        cancelReason: data.cancelReason,
        cancelKey: data.cancelKey,
      },

      select: chargeSelect,
    });

    await auditFinancialOperation(
      tx,
      actor,
      'CANCEL',
      'Charge',
      chargeId,
      data.cancelReason
    );

    return serializeCharge(row);
  });
}


// HORÁRIOS

const lessonScheduleInclude = {
  court: {
    select: {
      id: true,
      name: true,
      active: true,
    },
  },
};

function requireScheduleCourtAccess(context) {
  if (!context.permissions.includes('courts.read')) {
    fail(403, 'Acesso negado');
  }
}

function scheduleJSON(row) {
  const today = scheduleToday();

  const status = row.canceledBeforeStart
    ? 'CANCELED'
    : row.endsOn && row.endsOn < today
      ? 'ENDED'
      : 'ACTIVE';

  return {
    ...row,
    status,
    scheduledStart:
      status === 'ACTIVE' && row.startsOn > today,
    scheduledEnd:
      status === 'ACTIVE' && !!row.endsOn,
  };
}

async function getSchedule(tx, actor, classId, id) {
  const row = await tx.lessonSchedule.findUnique({
    where: scoped(actor, id),
    include: lessonScheduleInclude,
  });

  if (!row || row.lessonClassId !== classId) {
    fail(404, 'Horário não encontrado');
  }

  return row;
}

export async function listLessonSchedules(
  db, actor, classId, input = {}
) {
  requireId(classId);

  const context = await loadFinancialActor(
    db, actor, ['lessons.read']
  );

  requireScheduleCourtAccess(context);

  const q = parse(v.parseLessonScheduleQuery, input);

  const lessonClass = await db.lessonClass.findUnique({
    where: scoped(actor, classId),
    select: { id: true },
  });

  if (!lessonClass) fail(404, 'Turma não encontrada');

  const today = scheduleToday();

  const filters = {
    ALL: {},
    ACTIVE: {
      canceledBeforeStart: false,
      OR: [
        { endsOn: null },
        { endsOn: { gte: today } },
      ],
    },
    ENDED: {
      canceledBeforeStart: false,
      endsOn: { lt: today },
    },
    CANCELED: {
      canceledBeforeStart: true,
    },
  };

  const rows = await db.lessonSchedule.findMany({
    where: {
      arenaId: actor.arenaId,
      lessonClassId: classId,
      ...filters[q.status],
    },

    include: lessonScheduleInclude,

    orderBy: [
      { weekDay: 'asc' },
      { startMinute: 'asc' },
      { startsOn: 'desc' },
      { id: 'asc' },
    ],

    ...paginationOptions(q.page),
  });

  return paginatedResult(
    rows.map(scheduleJSON), q.page, 'schedules'
  );
}

export async function createLessonSchedule(
  db, actor, classId, input
) {
  requireId(classId);

  const data = parse(v.parseLessonSchedule, input);

  return write(db, actor, async (tx, context) => {
    requireScheduleCourtAccess(context);

    if (data.startsOn < scheduleToday()) {
      fail(409, 'Início não pode ser retroativo');
    }

    const lessonClass = await tx.lessonClass.findUnique({
      where: scoped(actor, classId),
    });

    if (!lessonClass) fail(404, 'Turma não encontrada');
    if (!lessonClass.active) fail(409, 'Turma inativa');

    await requireTeacher(tx, actor, lessonClass.teacherId);

    const slot = {
      ...data,
      lessonClassId: classId,
    };

    await assertLessonScheduleAvailable(
      tx,
      actor.arenaId,
      slot,
      lessonClass.teacherId
    );

    const row = await tx.lessonSchedule.create({
      data: {
        ...slot,
        arenaId: actor.arenaId,
      },

      include: lessonScheduleInclude,
    });

    await auditFinancialOperation(
      tx, actor, 'CREATE', 'LessonSchedule', row.id
    );

    return scheduleJSON(row);
  });
}

export async function endLessonSchedule(
  db, actor, classId, id, input
) {
  requireId(classId);
  requireId(id);

  const data = parse(v.parseLessonScheduleEnding, input);

  return write(db, actor, async (tx, context) => {
    requireScheduleCourtAccess(context);

    const previous = await getSchedule(
      tx, actor, classId, id
    );

    checkVersion(previous, data.expectedVersion);

    const today = scheduleToday();

    if (
      previous.canceledBeforeStart ||
      (previous.endsOn && previous.endsOn < today)
    ) {
      fail(409, 'Horário encerrado');
    }

    if (data.endsOn < today) {
      fail(409, 'Encerramento não pode ser retroativo');
    }

    const canceledBeforeStart =
      data.endsOn < previous.startsOn;

    // Estender uma vigência exige validar novamente
    // a disponibilidade futura.

    if (
      !canceledBeforeStart &&
      previous.endsOn &&
      data.endsOn > previous.endsOn
    ) {
      const lessonClass =
        await tx.lessonClass.findUniqueOrThrow({
          where: scoped(actor, classId),
        });

      await assertLessonScheduleAvailable(
        tx,
        actor.arenaId,
        {
          ...previous,
          endsOn: data.endsOn,
        },
        lessonClass.teacherId,
        id
      );
    }

    const row = await tx.lessonSchedule.update({
      where: scoped(actor, id),

      data: {
        canceledBeforeStart,
        endsOn: canceledBeforeStart
          ? null
          : data.endsOn,
        version: { increment: 1 },
      },

      include: lessonScheduleInclude,
    });

    await auditFinancialOperation(
      tx, actor, 'CANCEL',
      'LessonSchedule', id, data.reason
    );

    return scheduleJSON(row);
  });
}

export async function releaseLessonOccurrence(
  db, actor, classId, id, input
) {
  requireId(classId);
  requireId(id);

  const data = parse(v.parseLessonOccurrence, input);

  return write(db, actor, async (tx, context) => {
    requireScheduleCourtAccess(context);

    if (data.date < scheduleToday()) {
      fail(409, 'Não é possível alterar aulas anteriores');
    }

    const schedule = await getSchedule(
      tx, actor, classId, id
    );

    const lessonClass = await tx.lessonClass.findUnique({
      where: scoped(actor, classId),
    });

    if (!lessonClass?.active) {
      fail(409, 'Turma inativa');
    }

    if (!lessonOccursOn(schedule, data.date)) {
      fail(404, 'Aula não encontrada nesta data');
    }

    await requireActiveCourt(
      tx, actor.arenaId, schedule.courtId
    );

    const key = {
      arenaId: actor.arenaId,
      scheduleId: id,
      date: data.date,
    };

    const previous =
      await tx.lessonOccurrenceRelease.findFirst({
        where: key,
      });

    if (previous?.released === data.released) {
      return previous;
    }

    // Ao restaurar a aula, verificar se a quadra
    // continua disponível.

    if (!data.released) {
      await assertSlotsAvailable(
        tx,
        actor.arenaId,
        schedule.courtId,
        [{
          date: data.date,
          startMinute: schedule.startMinute,
          endMinute: schedule.endMinute,
        }],
        null,
        id
      );
    }

    const row = previous
      ? await tx.lessonOccurrenceRelease.update({
          where: scoped(actor, previous.id),
          data: {
            released: data.released,
            updatedById: actor.userId,
          },
        })
      : await tx.lessonOccurrenceRelease.create({
          data: {
            ...key,
            released: data.released,
            updatedById: actor.userId,
          },
        });

    await auditFinancialOperation(
      tx, actor,
      previous ? 'UPDATE' : 'CREATE',
      'LessonOccurrenceRelease', row.id
    );

    return row;
  });
}
