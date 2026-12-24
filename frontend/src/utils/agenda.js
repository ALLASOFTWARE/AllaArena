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


// Grade da agenda: posições em minutos, sem depender da tela.

export const SLOT_MINUTES = 30;

export function nowMinute(date = new Date()) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date).split(':').map(Number);

  return h * 60 + m;
}

// Reserva cancelada e horário liberado não ocupam a quadra.
export function occupiesCourt(event) {
  return event.status !== 'CANCELED' && !event.released;
}

// Das 6h às 24h, começando antes somente quando houver evento de madrugada.
export function gridRange(events) {
  const first = Math.min(360, ...events.map(e => e.startMinute));
  return { start: Math.floor(first / 60) * 60, end: 1440 };
}

function overlap(a, b) {
  return a.startMinute < b.endMinute && b.startMinute < a.endMinute;
}

export function freeSlots(events, range) {
  const busy = events.filter(occupiesCourt);
  const slots = [];

  for (let start = range.start; start < range.end; start += SLOT_MINUTES) {
    const slot = { startMinute: start, endMinute: start + SLOT_MINUTES };
    if (busy.some(e => overlap(e, slot))) continue;

    // Sugere uma hora, ou menos quando a quadra é ocupada antes disso.
    const next = Math.min(
      1440,
      ...busy.filter(e => e.startMinute >= slot.endMinute)
        .map(e => e.startMinute)
    );
    slots.push({ start, end: Math.min(start + 60, next) });
  }

  return slots;
}

// Quem ocupa a quadra usa a largura toda. Cancelados e liberados ficam à
// direita, divididos entre si, para não esconder o horário que está livre.
export function placeEvents(events) {
  const inactive = events.filter(e => !occupiesCourt(e))
    .sort((a, b) => a.startMinute - b.startMinute);
  const lanes = [];
  const laneOf = new Map();

  for (const event of inactive) {
    let lane = lanes.findIndex(end => end <= event.startMinute);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = event.endMinute;
    laneOf.set(event, lane);
  }

  return events.map(event => {
    if (occupiesCourt(event)) {
      const shared = inactive.some(e => overlap(e, event));
      return { event, left: 0, width: shared ? 50 : 100 };
    }

    const width = 50 / lanes.length;
    return { event, left: 50 + laneOf.get(event) * width, width };
  });
}
