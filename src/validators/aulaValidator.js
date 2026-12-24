import { CASH_PAYMENT_METHODS as lessonPaymentMethods } from './caixaValidator.js';
import { parseChargeCancellation } from './cobrancaValidator.js';
import { parseMoney } from './caixaValidator.js';
import { isValidId } from './commonValidator.js';
import { parsePage } from '../utils/pagination.js';

function object(value, allowed) {
  if (!value || typeof value !== 'object' ||
      Array.isArray(value) ||
      Object.keys(value).some(k => !allowed.includes(k))) {
    throw new Error('Dados inválidos');
  }
}

function text(value, max, optional = false) {
  if (optional && value == null) return null;

  if (typeof value !== 'string' ||
      value.includes('\0') ||
      value.trim().length > max ||
      (!optional && !value.trim())) {
    throw new Error('Texto inválido');
  }

  return value.trim() || null;
}

function integer(value, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error('Número inválido');
  }

  return value;
}

function optionalId(value) {
  if (value == null) return null;
  if (!isValidId(value)) throw new Error('Identificação inválida');
  return value;
}

function versionFields(input, update) {
  if (!update) return {};

  if (typeof input.active !== 'boolean') {
    throw new Error('Situação inválida');
  }

  return {
    active: input.active,
    expectedVersion: integer(input.expectedVersion, 1, 2147483646),
  };
}

export function parseLessonPlan(input, update = false) {
  object(input, [
    'name', 'description', 'billingKind', 'amount', 'dueDay',
    ...(update ? ['active', 'expectedVersion'] : []),
  ]);

  if (!['MONTHLY', 'PER_CLASS'].includes(input.billingKind)) {
    throw new Error('Forma de cobrança inválida');
  }

  if (input.billingKind === 'PER_CLASS' && input.dueDay != null) {
    throw new Error('Cobrança por aula não possui vencimento mensal');
  }

  return {
    name: text(input.name, 120),
    description: text(input.description, 500, true),
    billingKind: input.billingKind,
    amount: parseMoney(input.amount, { allowZero: false }),
    dueDay: input.billingKind === 'MONTHLY'
      ? integer(input.dueDay, 1, 31)
      : null,
    ...versionFields(input, update),
  };
}

export function parseLessonClass(input, update = false) {
  object(input, [
    'name', 'description', 'modality', 'kind',
    'teacherId', 'capacity',
    ...(update ? ['active', 'expectedVersion'] : []),
  ]);

  if (!['INDIVIDUAL', 'COLLECTIVE'].includes(input.kind)) {
    throw new Error('Tipo de turma inválido');
  }

  let capacity = null;

  if (input.kind === 'INDIVIDUAL') {
    if (input.capacity != null && input.capacity !== 1) {
      throw new Error('Aula individual possui capacidade de um aluno');
    }

    capacity = 1;
  } else if (input.capacity != null) {
    capacity = integer(input.capacity, 2, 2147483647);
  }

  return {
    name: text(input.name, 120),
    description: text(input.description, 500, true),
    modality: text(input.modality, 80),
    kind: input.kind,
    teacherId: optionalId(input.teacherId),
    capacity,
    ...versionFields(input, update),
  };
}

export function parseLessonQuery(input = {}, classes = false) {
  object(input, [
    'page', 'search', 'status',
    ...(classes ? ['teacherId', 'kind'] : ['billingKind']),
  ]);

  const page = parsePage(input.page);
  const status = input.status ?? 'ACTIVE';

  if (!page || !['ACTIVE', 'INACTIVE', 'ALL'].includes(status)) {
    throw new Error('Filtro inválido');
  }

  const result = {
    page,
    status,
    search: text(input.search, 120, true),
  };

  if (classes) {
    const kind = input.kind ?? 'ALL';

    if (!['ALL', 'INDIVIDUAL', 'COLLECTIVE'].includes(kind)) {
      throw new Error('Filtro inválido');
    }

    return {
      ...result,
      kind,
      teacherId: optionalId(input.teacherId),
    };
  }

  const billingKind = input.billingKind ?? 'ALL';

  if (!['ALL', 'MONTHLY', 'PER_CLASS'].includes(billingKind)) {
    throw new Error('Filtro inválido');
  }

  return { ...result, billingKind };
}


// MATRÍCULAS

function requiredId(value) {
  if (!isValidId(value)) {
    throw new Error('Identificação inválida');
  }

  return value;
}

function enrollmentDate(value) {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value.startsWith('0000-')) {
    throw new Error('Data inválida');
  }

  const date = new Date(value + 'T00:00:00.000Z');

  if (!Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value) {
    throw new Error('Data inválida');
  }

  return date;
}

export function parseEnrollmentCreate(input) {
  object(input, [
    'clientId',
    'lessonClassId',
    'lessonPlanId',
    'amount',
    'firstMonthAmount',
    'dueDay',
    'startDate',
  ]);

  return {
    clientId: requiredId(input.clientId),

    lessonClassId: requiredId(input.lessonClassId),

    lessonPlanId: requiredId(input.lessonPlanId),

    amount: Object.hasOwn(input, 'amount')
      ? parseMoney(input.amount, { allowZero: false })
      : undefined,

    firstMonthAmount: input.firstMonthAmount == null
      ? null
      : parseMoney(input.firstMonthAmount, { allowZero: false }),

    dueDay: Object.hasOwn(input, 'dueDay')
      ? input.dueDay === null
        ? null
        : integer(input.dueDay, 1, 31)
      : undefined,

    startDate: enrollmentDate(input.startDate),
  };
}

export function parseEnrollmentEnd(input) {
  object(input, [
    'endDate',
    'expectedVersion',
  ]);

  return {
    endDate: enrollmentDate(input.endDate),

    expectedVersion: integer(
      input.expectedVersion, 1, 2147483646
    ),
  };
}

export function parseEnrollmentQuery(input = {}) {
  object(input, [
    'page',
    'search',
    'status',
    'clientId',
    'lessonClassId',
    'lessonPlanId',
  ]);

  const page = parsePage(input.page);
  const status = input.status ?? 'ACTIVE';

  if (!page || !['ACTIVE', 'ENDED', 'CANCELED', 'ALL'].includes(status)) {
    throw new Error('Filtro inválido');
  }

  return {
    page,
    status,
    search: text(input.search, 120, true),
    clientId: optionalId(input.clientId),
    lessonClassId: optionalId(input.lessonClassId),
    lessonPlanId: optionalId(input.lessonPlanId),
  };
}


export function parseEnrollmentChargeQuery(input = {}) {
  object(input, ['page']);

  if (
    input.page !== undefined &&
    !['string', 'number'].includes(typeof input.page)
  ) {
    throw new Error('Consulta inválida');
  }

  const page = parsePage(input.page);

  if (!page) throw new Error('Consulta inválida');

  return { page };
}

export function parseLessonChargeCancellation(input) {
  object(input, [
    'expectedVersion',
    'cancelKey',
    'cancelReason',
  ]);

  return {
    expectedVersion: integer(
      input.expectedVersion,
      1,
      2147483646
    ),

    ...parseChargeCancellation({
      cancelKey: input.cancelKey,
      cancelReason: input.cancelReason,
    }),
  };
}

// HORÁRIOS DAS TURMAS

function parseScheduleDate(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value.startsWith('0000-')
  ) {
    throw new Error('Data inválida');
  }

  const date = new Date(value + 'T00:00:00.000Z');

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error('Data inválida');
  }

  return date;
}

export function parseLessonSchedule(input) {
  object(input, [
    'courtId', 'weekDay',
    'startMinute', 'endMinute',
    'startsOn', 'endsOn',
  ]);

  const courtId = optionalId(input.courtId);

  if (!courtId) throw new Error('Selecione uma quadra');

  const weekDay = integer(input.weekDay, 0, 6);
  const startMinute = integer(input.startMinute, 0, 1439);
  const endMinute = integer(input.endMinute, 1, 1440);

  if (startMinute >= endMinute) {
    throw new Error('Horário final deve ser posterior ao inicial');
  }

  const startsOn = parseScheduleDate(input.startsOn);

  const endsOn = input.endsOn == null
    ? null
    : parseScheduleDate(input.endsOn);

  const first = new Date(startsOn);

  first.setUTCDate(
    first.getUTCDate() +
    (weekDay - first.getUTCDay() + 7) % 7
  );

  if (endsOn && first > endsOn) {
    throw new Error('Período não possui nenhuma aula');
  }

  return {
    courtId, weekDay,
    startMinute, endMinute,
    startsOn, endsOn,
  };
}

export function parseLessonScheduleQuery(input = {}) {
  object(input, ['page', 'status']);

  if (
    input.page !== undefined &&
    !['string', 'number'].includes(typeof input.page)
  ) {
    throw new Error('Consulta inválida');
  }

  const page = parsePage(input.page);
  const status = input.status ?? 'ACTIVE';

  if (
    !page ||
    !['ACTIVE', 'ENDED', 'CANCELED', 'ALL'].includes(status)
  ) {
    throw new Error('Filtro inválido');
  }

  return { page, status };
}

export function parseLessonScheduleEnding(input) {
  object(input, [
    'endsOn', 'expectedVersion', 'reason',
  ]);

  return {
    endsOn: parseScheduleDate(input.endsOn),
    expectedVersion: integer(
      input.expectedVersion, 1, 2147483646
    ),
    reason: text(input.reason, 500, true),
  };
}

export function parseLessonOccurrence(input) {
  object(input, ['date', 'released']);

  if (typeof input.released !== 'boolean') {
    throw new Error('Situação inválida');
  }

  return {
    date: parseScheduleDate(input.date),
    released: input.released,
  };
}

// COBRANÇA POR AULA

export function parseLessonSessionCharge(input) {
  object(input, [
    'lessonDate',
    'startMinute',
    'dueDate',
    'operationKey',
    'payment',
  ]);

  const lessonDate = parseScheduleDate(input.lessonDate);

  const dueDate = input.dueDate == null
    ? lessonDate
    : parseScheduleDate(input.dueDate);

  if (dueDate < lessonDate) {
    throw new Error('Vencimento anterior à aula');
  }

  if (
    typeof input.operationKey !== 'string' ||
    !/^[A-Za-z0-9_-]{8,120}$/.test(input.operationKey)
  ) {
    throw new Error('Chave de operação inválida');
  }

  let payment = null;

  if (input.payment != null) {
    object(input.payment, [
      'sessionId',
      'method',
      'tenderedAmount',
    ]);

    if (!isValidId(input.payment.sessionId)) {
      throw new Error('Caixa inválido');
    }

    if (!lessonPaymentMethods.includes(input.payment.method)) {
      throw new Error('Forma de pagamento inválida');
    }

    payment = {
      sessionId: input.payment.sessionId.toLowerCase(),
      method: input.payment.method,
      tenderedAmount: parseMoney(
        input.payment.tenderedAmount,
        { allowZero: false }
      ),
    };
  }

  return {
    payment,
    lessonDate,
    startMinute: integer(input.startMinute, 0, 1439),
    dueDate,
    operationKey: input.operationKey,
  };
}
