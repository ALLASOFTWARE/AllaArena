export class WhatsAppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function fail(message) {
  throw new WhatsAppError(400, message);
}

function object(input, fields) {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some(key => !fields.includes(key))
  ) {
    fail('Dados inválidos');
  }
}

function integer(value, min, max) {
  if (
    !Number.isInteger(value) ||
    value < min ||
    value > max
  ) {
    fail('Valor inteiro inválido');
  }

  return value;
}

function version(value) {
  return integer(value, 0, 2147483646);
}

export function normalizeEvolutionUrl(value, mode) {
  if (
    typeof value !== 'string' ||
    value.length > 500 ||
    value !== value.trim()
  ) {
    fail('URL da Evolution inválida');
  }

  let url;

  try {
    url = new URL(value);
  } catch {
    fail('URL da Evolution inválida');
  }

  const localDevelopment =
    ['development', 'test'].includes(mode) &&
    ['localhost', '127.0.0.1'].includes(url.hostname);

  if (
    (
      url.protocol !== 'https:' &&
      !(localDevelopment && url.protocol === 'http:')
    ) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^[/a-zA-Z0-9_-]*$/.test(url.pathname)
  ) {
    fail('URL da Evolution inválida');
  }

  return url.origin + url.pathname.replace(/\/+$/, '');
}

export function allowedEvolutionUrl(value, env = process.env) {
  const mode = env.NODE_ENV || 'development';
  const url = normalizeEvolutionUrl(value, mode);

  let allowed;

  try {
    allowed = (env.EVOLUTION_ALLOWED_BASE_URLS || '')
      .split(',')
      .map(item => item.trim())
      .filter(Boolean)
      .map(item => normalizeEvolutionUrl(item, mode));

  } catch {
    throw new WhatsAppError(
      503, 'Servidores Evolution não configurados'
    );
  }

  if (!allowed.length) {
    throw new WhatsAppError(
      503, 'Servidores Evolution não configurados'
    );
  }

  if (!allowed.includes(url)) {
    fail('Servidor Evolution não autorizado');
  }

  return url;
}

export function parseWhatsAppSettings(input) {
  object(input, [
    'expectedVersion',
    'baseUrl',
    'apiKey',
    'windowStartMinute',
    'windowEndMinute',
    'defaultSendMinute',
  ]);

  const start = integer(input.windowStartMinute, 0, 1439);
  const end = integer(input.windowEndMinute, 1, 1440);
  const send = integer(input.defaultSendMinute, 0, 1439);

  if (start >= end || send < start || send >= end) {
    fail('Horário de envio fora da janela permitida');
  }

  if (
    'apiKey' in input &&
    (
      typeof input.apiKey !== 'string' ||
      input.apiKey.length > 1024 ||
      !/^[!-~]+$/.test(input.apiKey)
    )
  ) {
    fail('API Key inválida');
  }

  if (typeof input.baseUrl !== 'string') {
    fail('Informe a URL da Evolution');
  }

  return {
    expectedVersion: version(input.expectedVersion),
    baseUrl: input.baseUrl,
    apiKey: input.apiKey,
    windowStartMinute: start,
    windowEndMinute: end,
    defaultSendMinute: send,
  };
}

// Nesta fase, telefones brasileiros.
export function normalizeWhatsAppPhone(value) {
  if (
    typeof value !== 'string' ||
    !/^[+\d()\-\s]+$/.test(value)
  ) {
    return null;
  }

  const normalized = value.trim();

  if (
    normalized.includes('+') &&
    (
      !normalized.startsWith('+') ||
      normalized.indexOf('+', 1) !== -1
    )
  ) {
    return null;
  }

  let digits = normalized.replace(/\D/g, '');

  if (
    normalized.startsWith('+') &&
    !(digits.startsWith('55') && [12, 13].includes(digits.length))
  ) {
    return null;
  }

  if (
    digits.startsWith('55') &&
    [12, 13].includes(digits.length)
  ) {
    digits = digits.slice(2);
  }

  if (
    !/^[1-9]\d(?:[2-9]\d{7}|9\d{8})$/.test(digits)
  ) {
    return null;
  }

  return '+55' + digits;
}

export function parseWhatsAppPreference(input) {
  object(input, [
    'expectedVersion',
    'action',
    'consentPhone',
    'consentSource',
  ]);

  const action = input.action;

  if (![
    'GRANT', 'REVOKE', 'ENABLE', 'DISABLE',
    'BIRTHDAY_GRANT', 'BIRTHDAY_REVOKE',
  ].includes(action)) {
    fail('Ação de consentimento inválida');
  }

  const recorded = [
    'GRANT', 'REVOKE',
    'BIRTHDAY_GRANT', 'BIRTHDAY_REVOKE',
  ].includes(action);

  if (recorded) {
    if (
      typeof input.consentSource !== 'string' ||
      !input.consentSource.trim() ||
      input.consentSource.length > 200
    ) {
      fail('Informe a origem da autorização ou revogação');
    }
  } else if ('consentSource' in input) {
    fail('Dados de consentimento indevidos');
  }

  if (['GRANT', 'BIRTHDAY_GRANT'].includes(action)) {
    if (
      typeof input.consentPhone !== 'string' ||
      normalizeWhatsAppPhone(input.consentPhone) !==
        input.consentPhone
    ) {
      fail('Confirme o telefone autorizado');
    }
  } else if ('consentPhone' in input) {
    fail('Telefone de consentimento indevido');
  }

  return {
    expectedVersion: version(input.expectedVersion),
    action,
    consentPhone: input.consentPhone,
    consentSource: input.consentSource?.trim(),
  };
}

export function canReceiveWhatsApp(client, preference) {
  const phone = normalizeWhatsAppPhone(client?.phone);

  return Boolean(
    client?.active &&
    phone &&
    preference?.enabled &&
    preference.consentStatus === 'GRANTED' &&
    preference.consentPhone === phone
  );
}


export function canReceiveWhatsAppBirthday(client, preference) {
  return Boolean(
    canReceiveWhatsApp(client, preference) &&
    preference.birthdayConsentStatus === 'GRANTED' &&
    preference.birthdayConsentRecordedAt
  );
}
