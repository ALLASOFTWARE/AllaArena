import { parseChargeCancellation } from './cobrancaValidator.js';
import { parseChargeDate, parseChargeId } from './cobrancaValidator.js';
import { parseMoney } from './caixaValidator.js';
import { parsePage } from '../utils/pagination.js';

function object(input, allowed) {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some(key => !allowed.includes(key))
  ) {
    throw new Error('Dados inválidos');
  }
}

function text(value, max, optional = false) {
  if (optional && value == null) return null;

  if (
    typeof value !== 'string' ||
    value.includes('\0') ||
    value.trim().length > max ||
    (!optional && !value.trim())
  ) {
    throw new Error('Texto inválido');
  }

  return value.trim() || null;
}

function integer(value, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error('Número inválido');
  }

  return value;
}

function active(value) {
  if (typeof value !== 'boolean') {
    throw new Error('Situação inválida');
  }

  return value;
}

function version(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ||
    Number.isNaN(Date.parse(value)) ||
    new Date(value).toISOString() !== value
  ) {
    throw new Error('Versão inválida');
  }

  return value;
}

const amount = value =>
  parseMoney(value, { allowZero: false });

export function parsePlan(input, update = false) {
  object(input, [
    'name',
    'description',
    'amount',
    'dueDay',
    ...(update ? ['active', 'expectedUpdatedAt'] : []),
  ]);

  return {
    name: text(input.name, 120),
    description: text(input.description, 500, true),
    amount: amount(input.amount),
    dueDay: integer(input.dueDay, 1, 31),

    ...(update ? {
      active: active(input.active),
      expectedUpdatedAt: version(input.expectedUpdatedAt),
    } : {}),
  };
}

function schedules(value) {
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.length > 35
  ) {
    throw new Error('Informe os horários do grupo');
  }

  const rows = value.map(row => {
    object(row, [
      'weekDay',
      'startMinute',
      'endMinute',
    ]);

    return {
      weekDay: integer(row.weekDay, 0, 6),
      startMinute: integer(row.startMinute, 0, 1439),
      endMinute: integer(row.endMinute, 1, 1440),
    };
  }).sort(
    (a, b) =>
      a.weekDay - b.weekDay ||
      a.startMinute - b.startMinute
  );

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const previous = rows[i - 1];

    if (
      row.startMinute >= row.endMinute ||
      (
        previous?.weekDay === row.weekDay &&
        previous.endMinute > row.startMinute
      )
    ) {
      throw new Error('Horários sobrepostos ou inválidos');
    }
  }

  return rows;
}

export function parseGroup(input, update = false) {
  object(input, [
    'name',
    'description',
    'planId',
    'schedules',
    ...(update ? ['active', 'expectedUpdatedAt'] : []),
  ]);

  return {
    name: text(input.name, 120),
    description: text(input.description, 500, true),
    planId: parseChargeId(input.planId),
    schedules: schedules(input.schedules),

    ...(update ? {
      active: active(input.active),
      expectedUpdatedAt: version(input.expectedUpdatedAt),
    } : {}),
  };
}

export function parseMember(input) {
  object(input, [
    'clientId',
    'groupId',
    'startsOn',
    'monthlyAmount',
    'firstMonthAmount',
    'dueDay',
  ]);

  return {
    clientId: parseChargeId(input.clientId),
    groupId: parseChargeId(input.groupId),
    startsOn: parseChargeDate(input.startsOn),

    monthlyAmount: input.monthlyAmount == null
      ? null
      : amount(input.monthlyAmount),

    firstMonthAmount: input.firstMonthAmount == null
      ? null
      : amount(input.firstMonthAmount),

    dueDay: input.dueDay == null
      ? null
      : integer(input.dueDay, 1, 31),
  };
}

export function parseAssociationQuery(input = {}, members = false) {
  object(input, [
    'page',
    'search',
    'status',
    ...(members ? ['groupId', 'clientId'] : []),
  ]);

  const page = parsePage(input.page);
  const status = input.status ?? 'ALL';

  const statuses = members
    ? ['ALL', 'ACTIVE', 'ENDED', 'SCHEDULED']
    : ['ALL', 'ACTIVE', 'INACTIVE'];

  if (!page || !statuses.includes(status)) {
    throw new Error('Filtro inválido');
  }

  return {
    page,
    status,
    search: text(input.search, 120, true),

    ...(members ? {
      groupId: input.groupId == null
        ? null
        : parseChargeId(input.groupId),

      clientId: input.clientId == null
        ? null
        : parseChargeId(input.clientId),
    } : {}),
  };
}

export function parseMemberUpdate(input) {
  object(input, [
    'expectedUpdatedAt',
    'monthlyAmount',
    'dueDay',
    'firstMonthAmount',
  ]);

  const data = {
    expectedUpdatedAt: version(input.expectedUpdatedAt),
  };

  if ('monthlyAmount' in input) {
    data.monthlyAmount = amount(input.monthlyAmount);
  }

  if ('dueDay' in input) {
    data.dueDay = integer(input.dueDay, 1, 31);
  }

  if ('firstMonthAmount' in input) {
    data.firstMonthAmount =
      input.firstMonthAmount === null
        ? null
        : amount(input.firstMonthAmount);
  }

  if (Object.keys(data).length === 1) {
    throw new Error('Nenhuma alteração informada');
  }

  return data;
}

export function parseMemberEnding(input) {
  object(input, [
    'expectedUpdatedAt',
    'endsOn',
    'reason',
  ]);

  return {
    expectedUpdatedAt: version(input.expectedUpdatedAt),

    endsOn: input.endsOn == null
      ? null
      : parseChargeDate(input.endsOn),

    reason: text(input.reason, 1000, true),
  };
}

export function parseMemberChargeQuery(input = {}) {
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

export function parseMembershipCancellation(input) {
  object(input, [
    'expectedVersion',
    'cancelKey',
    'cancelReason',
  ]);

  return {
    expectedVersion: integer(
      input.expectedVersion,
      1,
      2147483647
    ),

    ...parseChargeCancellation({
      cancelKey: input.cancelKey,
      cancelReason: input.cancelReason,
    }),
  };
}
