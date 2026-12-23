export function today() {
  const p = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const get = type => p.find(x => x.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(date, days) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function dateLabel(date) {
  return new Date(date.slice(0, 10) + 'T00:00:00Z')
    .toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
      timeZone: 'UTC',
    });
}

export function timeLabel(minutes) {
  return String(Math.floor(minutes / 60)).padStart(2, '0')
    + ':' + String(minutes % 60).padStart(2, '0');
}

export function timeMinute(value, end = false) {
  if (end && value === '24:00') return 1440;
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new Error('Informe um horário válido.');
  }

  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

export async function allActiveCourts(service) {
  const courts = [];
  let page = 1;
  while (true) {
    const result = await service.courts({status:'ACTIVE', page});
    courts.push(...result.courts);
    if (!result.hasMore) return courts;
    page++;
  }
}
