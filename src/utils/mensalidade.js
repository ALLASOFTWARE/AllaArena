import { parseChargeDate } from '../validators/cobrancaValidator.js';
import { parseMoney } from '../validators/caixaValidator.js';

export function todayBrazil(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const f = Object.fromEntries(
    parts.map(p => [p.type, p.value])
  );

  return parseChargeDate(
    f.year + '-' + f.month + '-' + f.day
  );
}

const date = value => parseChargeDate(
  value instanceof Date
    ? value.toISOString().slice(0, 10)
    : value
);

const month = value => date(
  date(value).toISOString().slice(0, 7) + '-01'
);

export function membershipInvoiceAt(member, competence) {
  const first = date(member.startsOn);

  const end = member.endsOn == null
    ? null
    : date(member.endsOn);

  const period = date(competence + '-01');

  if (end && end < first) {
    throw new Error('Vigência inválida');
  }

  if (
    period < month(first) ||
    (end && period > month(end))
  ) {
    return null;
  }

  if (
    !Number.isInteger(member.dueDay) ||
    member.dueDay < 1 ||
    member.dueDay > 31
  ) {
    throw new Error('Vencimento inválido');
  }

  const last = new Date(period);

  last.setUTCMonth(
    last.getUTCMonth() + 1,
    0
  );

  const dueDate = new Date(period);

  dueDate.setUTCDate(
    Math.min(
      member.dueDay,
      last.getUTCDate()
    )
  );

  if (dueDate < first) {
    dueDate.setTime(first.getTime());
  }

  const raw =
    period.getTime() === month(first).getTime() &&
    member.firstMonthAmount != null
      ? member.firstMonthAmount
      : member.monthlyAmount;

  return {
    competenceDate: period,
    dueDate,
    amount: parseMoney(
      raw.toString(),
      { allowZero: false }
    ),
  };
}
