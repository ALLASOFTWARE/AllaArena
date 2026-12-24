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
