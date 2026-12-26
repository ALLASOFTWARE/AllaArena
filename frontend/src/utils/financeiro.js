export const paymentMethodLabel = {
  CASH: 'Dinheiro',
  PIX: 'Pix',
  DEBIT_CARD: 'Cartão de débito',
  CREDIT_CARD: 'Cartão de crédito',
};

export const cashMovementLabel = {
  RECEIPT: 'Recebimento',
  PAYMENT: 'Pagamento',
  SUPPLY: 'Suprimento',
  WITHDRAWAL: 'Sangria',
  REFUND: 'Devolução',
  REVERSAL_IN: 'Estorno de entrada',
  REVERSAL_OUT: 'Estorno de saída',
};

export function moneyToDecimal(
  value,
  {
    allowNegative = false,
    allowZero = true,
  } = {}
) {
  if (typeof value !== 'string') {
    throw new Error('Informe um valor válido.');
  }

  const normalized = value
    .trim()
    .replace(',', '.');

  if (!/^-?\d{1,16}(\.\d{1,2})?$/.test(normalized)) {
    throw new Error('Informe um valor monetário válido.');
  }

  const negative = normalized.startsWith('-');

  const [integer, fraction = ''] = normalized
    .replace(/^-/, '')
    .split('.');

  let cents =
    BigInt(integer) * 100n +
    BigInt(fraction.padEnd(2, '0'));

  if (negative) {
    cents = -cents;
  }

  if (!allowNegative && cents < 0n) {
    throw new Error('O valor não pode ser negativo.');
  }

  if (!allowZero && cents === 0n) {
    throw new Error('O valor deve ser maior que zero.');
  }

  const absolute = cents < 0n
    ? -cents
    : cents;

  return (
    `${cents < 0n ? '-' : ''}` +
    `${absolute / 100n}.` +
    String(absolute % 100n).padStart(2, '0')
  );
}

export function formatCurrency(value) {
  if (value === null || value === undefined) {
    return '—';
  }

  const normalized = String(value);

  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) {
    return '—';
  }

  const negative = normalized.startsWith('-');

  const [integer, fraction = ''] = normalized
    .replace(/^-/, '')
    .split('.');

  const formattedInteger = BigInt(integer)
    .toLocaleString('pt-BR');

  return (
    `${negative ? '-' : ''}R$ ` +
    `${formattedInteger},` +
    fraction.padEnd(2, '0')
  );
}

export function formatDateTime(value) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export function financialError(
  error,
  fallback = 'Não foi possível concluir a operação.'
) {
  return error?.detail || fallback;
}

export const chargeCategoryLabel = {
  CONSUMPTION: 'Consumo',
  MEMBERSHIP: 'Associação',
  TUITION: 'Mensalidade de aluno',
  LESSON: 'Aula avulsa',
  COURT_RENTAL: 'Aluguel de quadra',
  DAY_USE: 'Day Use',
  OTHER: 'Cobrança avulsa',
};

export const chargeStatusLabel = {
  PENDING: 'Pendente',
  OVERDUE: 'Vencida',
  PARTIAL: 'Pagamento parcial',
  PAID: 'Quitada',
  CANCELED: 'Cancelada',
};

export function formatDateOnly(value) {
  if (!value) return '—';

  const date = String(value).slice(0, 10);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return '—';
  }

  const [year, month, day] = date.split('-');

  return `${day}/${month}/${year}`;
}

export function todayCivil() {
  const parts = new Intl.DateTimeFormat(
    'en-CA',
    {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }
  ).formatToParts(new Date());

  const fields = Object.fromEntries(
    parts.map(part => [
      part.type,
      part.value,
    ])
  );

  return `${fields.year}-${fields.month}-${fields.day}`;
}

// Dias entre duas datas civis, sem depender do fuso do aparelho.
function civilDays(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

// Texto do vencimento. Contas quitadas ou canceladas mostram somente a data.
export function dueText(dueDate, open = true, today = todayCivil()) {
  const formatted = formatDateOnly(dueDate);
  if (formatted === '—') return 'Sem vencimento';
  if (!open) return `Vencimento ${formatted}`;

  const days = civilDays(today, String(dueDate).slice(0, 10));
  if (days === 0) return 'Vence hoje';
  if (days === 1) return 'Vence amanhã';
  if (days === -1) return 'Venceu ontem';
  if (days < 0) return `Venceu há ${-days} dias (${formatted})`;
  return `Vence em ${formatted}`;
}

// Diferença do fechamento em palavras; o sinal sozinho gera dúvida no balcão.
export function differenceText(value) {
  const text = formatCurrency(value);
  if (text === '—') return text;
  if (/^-?R\$ 0,00$/.test(text)) return 'Confere';
  return text.startsWith('-') ? `Falta ${text.slice(1)}` : `Sobra ${text}`;
}
