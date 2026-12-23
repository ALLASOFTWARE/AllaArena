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

function text(value, max) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.includes('\0') ||
    value.trim().length > max
  ) {
    throw new Error('Texto inválido');
  }

  return value.trim();
}

function parseVersion(value) {
  if (
    typeof value !== 'string' ||
    Number.isNaN(Date.parse(value)) ||
    new Date(value).toISOString() !== value
  ) {
    throw new Error('Versão inválida');
  }

  return value;
}

export function parseCourt(input, update = false) {
  object(input, [
    'name',
    'modalities',
    'hourlyRate',
    ...(update ? ['active', 'expectedUpdatedAt'] : []),
  ]);

  if (
    !Array.isArray(input.modalities) ||
    input.modalities.length < 1 ||
    input.modalities.length > 10
  ) {
    throw new Error('Informe as modalidades da quadra');
  }

  const modalities = input.modalities.map(
    value => text(value, 80)
  );

  if (
    new Set(modalities.map(value => value.toLowerCase()))
      .size !== modalities.length
  ) {
    throw new Error('Modalidades duplicadas');
  }

  const result = {
    name: text(input.name, 120),
    modalities,
    hourlyRate: parseMoney(input.hourlyRate),
  };

  if (update) {
    if (typeof input.active !== 'boolean') {
      throw new Error('Situação inválida');
    }

    result.active = input.active;
    result.expectedUpdatedAt = parseVersion(
      input.expectedUpdatedAt
    );
  }

  return result;
}

export function parseCourtQuery(input = {}) {
  object(input, ['search', 'status', 'page']);

  const status = input.status ?? 'ACTIVE';
  const page = parsePage(input.page);

  if (
    !page ||
    !['ALL', 'ACTIVE', 'INACTIVE'].includes(status)
  ) {
    throw new Error('Filtro inválido');
  }

  return {
    status,
    page,
    search: input.search === undefined || input.search === ''
      ? ''
      : text(input.search, 120),
  };
}
