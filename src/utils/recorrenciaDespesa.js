function civilDate(value) {
  const date = value instanceof Date
    ? new Date(value.getTime())
    : typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T00:00:00.000Z`)
      : new Date(NaN);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(11) !== '00:00:00.000Z' ||
    (typeof value === 'string' &&
      date.toISOString().slice(0, 10) !== value)
  ) {
    throw new Error('Data inválida');
  }

  return date;
}

function dateAt(year, month, day) {
  const date = new Date('2000-01-01T00:00:00.000Z');

  date.setUTCFullYear(year, month, day);

  if (Number.isNaN(date.getTime())) {
    throw new Error('Data inválida');
  }

  return date;
}

function lastDay(year, month) {
  return dateAt(year, month + 1, 0).getUTCDate();
}

export function expenseOccurrenceAt(rule, index = 0) {
  if (!Number.isSafeInteger(index) || index < 0) {
    throw new Error('Índice de recorrência inválido');
  }

  const first = civilDate(rule.firstDueDate);

  const end = rule.endDate == null
    ? null
    : civilDate(rule.endDate);

  if (end && end < first) {
    throw new Error('Data final anterior ao início');
  }

  const { frequency, anchorDay } = rule;

  const year = first.getUTCFullYear();
  const month = first.getUTCMonth();

  let scheduledDue;
  let competenceDate;

  if (frequency === 'WEEKLY') {
    if (anchorDay != null) {
      throw new Error('Âncora semanal inválida');
    }

    scheduledDue = dateAt(
      year,
      month,
      first.getUTCDate() + index * 7
    );

    const weekday = scheduledDue.getUTCDay();

    const offset = (weekday + 6) % 7;

    competenceDate = dateAt(
      scheduledDue.getUTCFullYear(),
      scheduledDue.getUTCMonth(),
      scheduledDue.getUTCDate() - offset
    );
  } else if (
    frequency === 'MONTHLY' ||
    frequency === 'YEARLY'
  ) {
    if (
      !Number.isInteger(anchorDay) ||
      anchorDay < 1 ||
      anchorDay > 31
    ) {
      throw new Error('Dia âncora inválido');
    }

    if (
      first.getUTCDate() !==
      Math.min(anchorDay, lastDay(year, month))
    ) {
      throw new Error('Primeiro vencimento incompatível');
    }

    const target = frequency === 'MONTHLY'
      ? dateAt(year, month + index, 1)
      : dateAt(year + index, month, 1);

    const targetYear = target.getUTCFullYear();
    const targetMonth = target.getUTCMonth();

    scheduledDue = dateAt(
      targetYear,
      targetMonth,
      Math.min(
        anchorDay,
        lastDay(targetYear, targetMonth)
      )
    );

    competenceDate = frequency === 'MONTHLY'
      ? dateAt(targetYear, targetMonth, 1)
      : dateAt(targetYear, 0, 1);
  } else {
    throw new Error('Periodicidade inválida');
  }

  if (end && scheduledDue > end) {
    return null;
  }

  return {
    competenceDate,
    scheduledDue,
  };
}
export function expenseGenerationHorizon(today) {
  const date = civilDate(today);

  return dateAt(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 7
  );
}

export function pendingExpenseOccurrences(
  rule,
  throughDate,
  {
    occupied = [],
    pauses = [],
    limit = 50,
  } = {}
) {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    throw new Error('Limite de geração inválido');
  }

  if (!rule.active) return [];

  const horizon = civilDate(throughDate);

  const existing = new Set(
    occupied.map(value => civilDate(value).getTime())
  );

  const intervals = pauses.map(pause => ({
    start: civilDate(pause.pausedOn),
    end: pause.resumedOn == null
      ? null
      : civilDate(pause.resumedOn),
  }));

  const results = [];

  for (let index = 0; results.length < limit; index++) {
    const occurrence = expenseOccurrenceAt(rule, index);

    if (!occurrence || occurrence.scheduledDue > horizon) {
      break;
    }

    if (existing.has(occurrence.competenceDate.getTime())) {
      continue;
    }

    const paused = intervals.some(interval =>
      occurrence.scheduledDue >= interval.start &&
      (
        interval.end == null ||
        occurrence.scheduledDue < interval.end
      )
    );

    if (paused) continue;

    results.push(occurrence);
  }

  return results;
}
