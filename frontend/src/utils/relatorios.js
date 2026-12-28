import { formatDateOnly, moneyToDecimal, todayCivil } from './financeiro.js';
import { hasPermission } from './permissoes.js';

// Os mesmos perfis que a API aceita. O servidor continua decidindo.
const reportRoles = ['OWNER', 'ADMIN', 'FINANCE'];

const tabs = [
  {
    value: 'financeiro', label: 'Financeiro', kind: 'financial',
    any: ['sales.read', 'payments.read', 'payables.read', 'charges.read'],
  },
  { value: 'vendas', label: 'Vendas', kind: 'sales', any: ['sales.read'] },
  { value: 'quadras', label: 'Quadras', kind: 'courts', all: ['reservations.read', 'courts.read'] },
  {
    value: 'pessoas', label: 'Pessoas', kind: 'people',
    any: ['clients.read', 'associations.read', 'lessons.read', 'charges.read', 'payments.read'],
  },
];

export function reportTabs(user) {
  if (!reportRoles.includes(user?.role)) return [];
  const can = permission => hasPermission(user, permission);
  return tabs.filter(tab => (tab.any ? tab.any.some(can) : tab.all.every(can)));
}

// Período

const presets = [
  { value: 'hoje', label: 'Hoje' },
  { value: '7dias', label: '7 dias' },
  { value: 'mes', label: 'Este mês' },
  { value: 'mes-passado', label: 'Mês passado' },
  // Só a agenda tem o que mostrar adiante.
  { value: 'proximos', label: 'Próximos 7 dias', only: 'quadras' },
  { value: 'outro', label: 'Outro período' },
];

export function periodPresets(tab) {
  return presets.filter(item => !item.only || item.only === tab);
}

const utc = date => new Date(`${date}T00:00:00Z`);
const civil = date => date.toISOString().slice(0, 10);

function addDays(date, days) {
  const next = utc(date);
  next.setUTCDate(next.getUTCDate() + days);
  return civil(next);
}

const daysBetween = ({ from, to }) => Math.round((utc(to) - utc(from)) / 86400000) + 1;

export function periodDates(preset, today = todayCivil()) {
  if (preset === 'hoje') return { from: today, to: today };
  if (preset === '7dias') return { from: addDays(today, -6), to: today };
  if (preset === 'proximos') return { from: today, to: addDays(today, 6) };
  if (preset === 'mes-passado') {
    const to = addDays(`${today.slice(0, 7)}-01`, -1);
    return { from: `${to.slice(0, 7)}-01`, to };
  }
  return { from: `${today.slice(0, 7)}-01`, to: today };
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false;
  const date = utc(value);
  return !Number.isNaN(date.getTime()) && civil(date) === value;
}

export function periodError({ from, to }) {
  if (!validDate(from) || !validDate(to)) return 'Informe a data inicial e a data final.';
  if (from > to) return 'A data inicial precisa ser anterior à data final.';
  if (daysBetween({ from, to }) > 366) return 'Escolha um período de até 366 dias.';
  return '';
}

// O endereço da página guarda a aba e o período. Valor inválido volta ao mês atual.
export function periodFromParams(params, tab, today = todayCivil()) {
  const preset = params.get('periodo');
  if (preset === 'outro') {
    const custom = { from: params.get('de'), to: params.get('ate') };
    if (!periodError(custom)) return { preset, ...custom };
  } else if (periodPresets(tab).some(item => item.value === preset)) {
    return { preset, ...periodDates(preset, today) };
  }
  return { preset: 'mes', ...periodDates('mes', today) };
}

export function periodLabel({ from, to }) {
  return from === to ? formatDateOnly(from) : `${formatDateOnly(from)} a ${formatDateOnly(to)}`;
}

// Textos

export function count(total, one, many) {
  return `${Number(total).toLocaleString('pt-BR')} ${Number(total) === 1 ? one : many}`;
}

export const isZero = value => !/[1-9]/.test(String(value ?? ''));

export function formatMinutes(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours && rest) return `${rest}min`;
  return `${hours.toLocaleString('pt-BR')}h${rest ? String(rest).padStart(2, '0') : ''}`;
}

export const originLabel = {
  RESERVATION: 'Reserva de quadra',
  MANUAL: 'Cobrança avulsa',
  SALE: 'Comanda ou venda',
  MEMBERSHIP: 'Associação',
  LESSON_ENROLLMENT: 'Matrícula em aula',
  LESSON_SESSION: 'Aula avulsa',
};

export const paymentSourceLabel = {
  CASH_SESSION: 'Saiu do caixa',
  EXTERNAL: 'Pago fora do caixa',
};

export const saleKindLabel = { TAB: 'Comandas', DIRECT: 'Vendas diretas' };

export const weekDays = [
  'Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado',
];

// Séries dos gráficos

const toCents = value => BigInt(moneyToDecimal(value, { allowNegative: true }).replace('.', ''));

function fromCents(value) {
  const absolute = value < 0n ? -value : value;
  return `${value < 0n ? '-' : ''}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
}

const add = (a, b) => (typeof b === 'string' ? fromCents(toCents(a) + toCents(b)) : a + b);

const monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' });

// Uma coluna por dia, inclusive os dias sem movimento. Acima de 62 dias as
// colunas não caberiam no celular: os valores da API são somados por mês.
// empty: valor de um dia sem movimento em cada campo, como { netAmount: '0.00' }.
export function dateSeries(period, rows, dateKey, empty) {
  const byDate = new Map(rows.map(row => [row[dateKey], row]));
  const total = daysBetween(period);
  const monthly = total > 62;
  const groups = new Map();

  for (let index = 0; index < total; index += 1) {
    const date = addDays(period.from, index);
    const key = monthly ? date.slice(0, 7) : date;

    if (!groups.has(key)) {
      groups.set(key, {
        key,
        label: monthly
          ? monthFormat.format(utc(date))
          : `${dayFormat.format(utc(date))}, ${formatDateOnly(date)}`,
        tick: monthly
          ? `${date.slice(5, 7)}/${date.slice(2, 4)}`
          : `${date.slice(8, 10)}/${date.slice(5, 7)}`,
        ...empty,
      });
    }

    const row = byDate.get(date);
    if (!row) continue;
    const group = groups.get(key);
    for (const field of Object.keys(empty)) group[field] = add(group[field], row[field]);
  }

  return { monthly, rows: [...groups.values()] };
}

// Escala com valores redondos, sempre incluindo o zero.
export function axisTicks(values, integer = false) {
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  if (max === min) return [0, 1];

  const rough = (max - min) / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  let step = [1, 2, 5, 10].find(factor => factor * power >= rough) * power;
  if (integer) step = Math.max(1, Math.ceil(step));

  const ticks = [];
  for (let index = Math.floor(min / step); index <= Math.ceil(max / step); index += 1) {
    ticks.push(Number((index * step).toFixed(2)));
  }
  return ticks;
}

// Só as horas entre o primeiro e o último horário agendado.
export function busyHours(hourly) {
  const busy = hourly.filter(row => row.scheduledMinutes > 0);
  if (!busy.length) return [];
  return hourly
    .filter(row => row.hour >= busy[0].hour && row.hour <= busy.at(-1).hour)
    .map(row => ({
      ...row,
      key: row.hour,
      tick: `${row.hour}h`,
      label: `Das ${row.hour}h às ${row.hour + 1}h`,
    }));
}

// O que o relatório de quadras não consegue contar no período escolhido.
export function courtCoverageText(period, coverage) {
  const { recurringFrom } = coverage;
  if (!recurringFrom) {
    return 'Este período já passou e mostra somente as reservas avulsas. Associações e aulas são contadas apenas de hoje em diante.';
  }
  if (recurringFrom > period.from) {
    return `Até ${formatDateOnly(addDays(recurringFrom, -1))}, aparecem somente as reservas avulsas. Associações e aulas são contadas a partir de ${formatDateOnly(recurringFrom)}.`;
  }
  return '';
}
