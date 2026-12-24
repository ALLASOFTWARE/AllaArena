import { normalizePhone } from './clienteValidator.js';
import { parsePage } from '../utils/pagination.js';

function object(input, allowed) {
  if (!input || typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).some(key => !allowed.includes(key))) {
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

export function parseTeacher(input, update = false) {
  object(input, [
    'name', 'phone', 'note',
    ...(update ? ['active', 'expectedVersion'] : []),
  ]);

  const phone = input.phone == null ||
    (typeof input.phone === 'string' && !input.phone.trim())
    ? null
    : normalizePhone(input.phone);

  if (update) {
    if (typeof input.active !== 'boolean') {
      throw new Error('Situação inválida');
    }

    if (!Number.isSafeInteger(input.expectedVersion) ||
        input.expectedVersion < 1 ||
        input.expectedVersion >= 2147483647) {
      throw new Error('Versão inválida');
    }
  }

  return {
    name: text(input.name, 200),
    phone,
    note: text(input.note, 500, true),
    ...(update ? {
      active: input.active,
      expectedVersion: input.expectedVersion,
    } : {}),
  };
}

export function parseTeacherQuery(input = {}) {
  object(input, ['search', 'status', 'page']);

  const page = parsePage(input.page);
  const status = input.status ?? 'ACTIVE';

  if (!page || !['ALL', 'ACTIVE', 'INACTIVE'].includes(status)) {
    throw new Error('Filtro inválido');
  }

  return {
    page,
    status,
    search: text(input.search, 120, true),
  };
}
