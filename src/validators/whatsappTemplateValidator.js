import { WhatsAppError } from './whatsappValidator.js';

const common = ['CLIENT_NAME', 'ARENA_NAME'];

const monthly = [
  ...common,
  'DUE_DATE',
  'AMOUNT_DUE',
];

const reservation = [
  ...common,
  'RESERVATION_DATE',
  'RESERVATION_START',
  'RESERVATION_END',
  'COURT_NAME',
];

export const templateParameters = Object.freeze({
  MONTHLY_BEFORE_DUE: monthly,
  MONTHLY_DUE: monthly,
  MONTHLY_OVERDUE: monthly,

  CREDIT_REMINDER: [
    ...common,
    'CREDIT_BALANCE',
  ],

  RESERVATION_CONFIRMATION: reservation,
  RESERVATION_REMINDER: reservation,

  PAYMENT_CONFIRMATION: [
    ...common,
    'PAYMENT_AMOUNT',
    'PAYMENT_DATE',
  ],

  BIRTHDAY: common,
});

function fail(message) {
  throw new WhatsAppError(400, message);
}

export function parseTemplateKind(kind) {
  if (
    typeof kind !== 'string' ||
    !Object.hasOwn(templateParameters, kind)
  ) {
    fail('Tipo de mensagem inválido');
  }

  return kind;
}

export function parseTemplateSettings(kind, input) {
  parseTemplateKind(kind);

  const fields = [
    'expectedVersion',
    'providerName',
    'language',
    'bodyParameters',
    'enabled',
  ];

  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).length !== fields.length ||
    !fields.every(field => Object.hasOwn(input, field))
  ) {
    fail('Dados inválidos');
  }

  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 0 ||
    input.expectedVersion >= 2147483647
  ) {
    fail('Versão inválida');
  }

  if (
    typeof input.providerName !== 'string' ||
    !/^[a-z0-9_]{1,120}$/.test(input.providerName)
  ) {
    fail('Nome do modelo inválido');
  }

  if (
    typeof input.language !== 'string' ||
    !/^[a-z]{2,3}(_[A-Z]{2})?$/.test(input.language)
  ) {
    fail('Idioma inválido');
  }

  if (
    !Array.isArray(input.bodyParameters) ||
    input.bodyParameters.length > 12 ||
    !input.bodyParameters.every(
      key => templateParameters[kind].includes(key)
    )
  ) {
    fail('Parâmetros incompatíveis com o modelo');
  }

  if (typeof input.enabled !== 'boolean') {
    fail('Situação inválida');
  }

  return {
    expectedVersion: input.expectedVersion,
    providerName: input.providerName,
    language: input.language,
    bodyParameters: [...input.bodyParameters],
    enabled: input.enabled,
  };
}
