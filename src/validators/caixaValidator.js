import { isValidId } from './commonValidator.js';

// Formas de pagamento aceitas pelo financeiro.

export const CASH_PAYMENT_METHODS = Object.freeze([
  'CASH',
  'PIX',
  'DEBIT_CARD',
  'CREDIT_CARD',
]);

// Limite correspondente ao Decimal(18, 2).

const MAX_MONEY_CENTS = 999999999999999999n;

// Validação dos objetos recebidos pela API.

function validateObject(input, allowedFields) {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some(
      key => !allowedFields.includes(key)
    )
  ) {
    throw new Error('Dados inválidos');
  }
}

// Validação de identificadores.

export function parseCashId(value) {
  if (!isValidId(value)) {
    throw new Error('Identificador inválido');
  }

  return value;
}

// Validação de textos obrigatórios.

function requiredText(value, maxLength) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.trim().length > maxLength
  ) {
    throw new Error('Texto inválido');
  }

  return value.trim();
}

// Validação de textos opcionais.

function optionalText(value, maxLength) {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    throw new Error('Texto inválido');
  }

  const text = value.trim();

  if (text.length > maxLength) {
    throw new Error('Texto inválido');
  }

  return text || null;
}

// Identificação de uma operação para impedir duplicidade.

function parseOperationKey(value) {
  if (
    typeof value !== 'string' ||
    !/^[A-Za-z0-9_-]{8,120}$/.test(value)
  ) {
    throw new Error('Chave de operação inválida');
  }

  return value;
}

// ==================================================
// VALORES MONETÁRIOS
// ==================================================

// Converte valores decimais textuais em centavos inteiros.
// Não utiliza Number, parseFloat ou arredondamento binário.

export function moneyToCents(value) {
  if (
    typeof value !== 'string' ||
    !/^-?\d{1,16}(?:\.\d{1,2})?$/.test(value.trim())
  ) {
    throw new Error('Valor monetário inválido');
  }

  const text = value.trim();

  const negative = text.startsWith('-');

  const unsigned = negative
    ? text.slice(1)
    : text;

  const [integer, fraction = ''] =
    unsigned.split('.');

  const cents =
    BigInt(integer) * 100n +
    BigInt(fraction.padEnd(2, '0'));

  if (cents > MAX_MONEY_CENTS) {
    throw new Error('Valor monetário excede o limite');
  }

  return negative ? -cents : cents;
}

// Converte centavos inteiros para o formato decimal do Prisma.

export function centsToMoney(cents) {
  if (
    typeof cents !== 'bigint' ||
    cents > MAX_MONEY_CENTS ||
    cents < -MAX_MONEY_CENTS
  ) {
    throw new Error('Valor monetário inválido');
  }

  const negative = cents < 0n;

  const absolute = negative ? -cents : cents;

  const integer = absolute / 100n;

  const fraction = String(
    absolute % 100n
  ).padStart(2, '0');

  return `${negative ? '-' : ''}${integer}.${fraction}`;
}

// Validação e normalização de valores monetários.

export function parseMoney(
  value,
  {
    allowZero = true,
    allowNegative = false,
  } = {}
) {
  const cents = moneyToCents(value);

  if (!allowZero && cents === 0n) {
    throw new Error('O valor deve ser diferente de zero');
  }

  if (!allowNegative && cents < 0n) {
    throw new Error('Valor negativo não permitido');
  }

  return centsToMoney(cents);
}


// ==================================================
// CADASTRO DE CAIXAS
// ==================================================

export function parseCashRegisterCreate(input) {
  validateObject(input, ['name']);

  return {
    name: requiredText(input.name, 120),
  };
}

export function parseCashRegisterUpdate(input) {
  validateObject(input, ['name', 'active']);

  if (Object.keys(input).length === 0) {
    throw new Error('Dados inválidos');
  }

  const data = {};

  if ('name' in input) {
    data.name = requiredText(input.name, 120);
  }

  if ('active' in input) {
    if (typeof input.active !== 'boolean') {
      throw new Error('Situação inválida');
    }

    data.active = input.active;
  }

  return data;
}


// ==================================================
// ABERTURA DE CAIXA
// ==================================================

export function parseCashSessionOpen(input) {
  validateObject(input, [
    'cashRegisterId',
    'openingAmount',
    'openingKey',
    'openingNote',
  ]);

  return {
    cashRegisterId: parseCashId(
      input.cashRegisterId
    ),

    openingAmount: parseMoney(
      input.openingAmount
    ),

    openingKey: parseOperationKey(
      input.openingKey
    ),

    openingNote: optionalText(
      input.openingNote,
      1000
    ),
  };
}


// ==================================================
// SANGRIA E SUPRIMENTO
// ==================================================

export function parseCashManualMovement(input) {
  validateObject(input, [
    'type',
    'amount',
    'description',
    'reason',
    'operationKey',
  ]);

  if (
    !['SUPPLY', 'WITHDRAWAL'].includes(input.type)
  ) {
    throw new Error('Movimentação não permitida');
  }

  return {
    type: input.type,

    // Sangria e suprimento utilizam dinheiro físico.
    method: 'CASH',

    amount: parseMoney(input.amount, {
      allowZero: false,
    }),

    description: optionalText(
      input.description,
      500
    ),

    reason: optionalText(
      input.reason,
      1000
    ) ?? (input.type === 'SUPPLY' ? 'Suprimento de caixa — motivo não informado (automático)' : 'Sangria de caixa — motivo não informado (automático)'),

    operationKey: parseOperationKey(
      input.operationKey
    ),
  };
}


// ==================================================
// FECHAMENTO DE CAIXA
// ==================================================

export function parseCashSessionClose(input) {
  validateObject(input, [
    'closingKey',
    'closingNote',
    'counts',
  ]);

  if (
    !Array.isArray(input.counts) ||
    input.counts.length !== CASH_PAYMENT_METHODS.length
  ) {
    throw new Error(
      'Informe a conferência de todas as formas de pagamento'
    );
  }

  const counts = input.counts.map(item => {
    validateObject(item, [
      'method',
      'countedAmount',
    ]);

    if (!CASH_PAYMENT_METHODS.includes(item.method)) {
      throw new Error(
        'Forma de pagamento inválida'
      );
    }

    return {
      method: item.method,

      countedAmount: parseMoney(
        item.countedAmount,
        {
          allowNegative: item.method !== 'CASH',
        }
      ),
    };
  });

  const methods = new Set(
    counts.map(item => item.method)
  );

  if (methods.size !== CASH_PAYMENT_METHODS.length) {
    throw new Error(
      'Formas de pagamento duplicadas'
    );
  }

  return {
    closingKey: parseOperationKey(
      input.closingKey
    ),

    closingNote: optionalText(
      input.closingNote,
      1000
    ),

    counts,
  };
}