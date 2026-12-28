import { formatQuantity } from './estoque.js';
import {
  chargeCategoryLabel, formatCurrency, formatDateOnly, formatDateTime, paymentMethodLabel,
} from './financeiro.js';
import {
  courtCoverageText, formatMinutes, originLabel, paymentSourceLabel, periodLabel, saleKindLabel, weekDays,
} from './relatorios.js';

// Conteúdo dos arquivos exportados: o mesmo para PDF e Excel, só com o que a
// API devolveu. Cada seção vira uma tabela no PDF e uma aba no Excel.

const cell = type => value => ({ type, value });
const text = cell('text');
const money = cell('money');
const number = cell('number');
const quantity = cell('quantity');
const minutes = cell('minutes');
const date = cell('date');

export const numericTypes = new Set(['money', 'number', 'quantity', 'minutes', 'date']);

export function cellText({ type, value }) {
  if (value === null || value === undefined || value === '') return '';
  if (type === 'money') return formatCurrency(value);
  if (type === 'quantity') return formatQuantity(value);
  if (type === 'minutes') return formatMinutes(value);
  if (type === 'date') return formatDateOnly(value);
  if (type === 'number') return Number(value).toLocaleString('pt-BR');
  return String(value);
}

const section = (title, columns, rows, note = '') => ({ title, columns, rows, note });

const indicators = (title, rows, note) => section(
  title, ['Indicador', 'Valor'],
  rows.filter(Boolean).map(([label, value]) => [text(label), value]),
  note
);

const category = row => chargeCategoryLabel[row.category] ?? row.category;
const method = row => paymentMethodLabel[row.method] ?? row.method;

const movement = (title, label, rows, name) => section(
  title, [label, 'Bruto', 'Estornos', 'Líquido'],
  rows.map(row => [text(name(row)), money(row.grossAmount), money(row.reversedAmount), money(row.netAmount)])
);

function financial(report) {
  const { sales, receipts, expenses, receivables, payables } = report;
  const today = `Posição de ${formatDateOnly(report.asOf)}. Não muda com o período.`;
  const result = report.financialResult !== undefined;

  return [
    (sales || receipts || expenses) && indicators('Resumo do período', [
      receipts && ['Recebido, antes dos estornos', money(receipts.grossAmount)],
      receipts && ['Estornos de recebimentos', money(receipts.reversedAmount)],
      receipts && ['Recebido', money(receipts.netAmount)],
      expenses && ['Despesas pagas, antes dos estornos', money(expenses.grossAmount)],
      expenses && ['Estornos de despesas', money(expenses.reversedAmount)],
      expenses && ['Despesas pagas', money(expenses.netAmount)],
      result && ['Resultado financeiro', money(report.financialResult)],
      sales && ['Vendido em comandas e vendas', money(sales.totalAmount)],
      sales && ['Vendas fechadas', number(sales.closedCount)],
    ], [
      result && 'O resultado é o recebido menos as despesas pagas. Não é o lucro nem o saldo do caixa.',
      sales && 'O vendido inclui o que ainda não foi pago.',
    ].filter(Boolean).join(' ')),
    report.daily && section(
      'Movimento por dia',
      ['Dia', receipts && 'Recebido', expenses && 'Despesas pagas', result && 'Resultado'].filter(Boolean),
      report.daily.map(row => [
        date(row.day), receipts && money(row.receivedNet), expenses && money(row.expensesNet), result && money(row.financialResult),
      ].filter(Boolean))
    ),
    receipts && movement('Recebido por forma', 'Forma de pagamento', receipts.byMethod, method),
    receipts && movement('Recebido por tipo', 'Tipo', receipts.byCategory, category),
    receipts && movement('Recebido por origem', 'Origem', receipts.byOrigin,
      row => `${originLabel[row.origin] ?? row.origin} (${category(row).toLowerCase()})`),
    expenses && movement('Despesas por categoria', 'Categoria', expenses.byCategory, row => row.category),
    expenses && movement('Despesas por forma', 'Forma de pagamento', expenses.byMethod, method),
    expenses && movement('Despesas por saída', 'Saída', expenses.bySource, row => paymentSourceLabel[row.source] ?? row.source),
    receivables && section('A receber', ['Tipo', 'Cobranças', 'Em aberto', 'Vencidas', 'Já venceu'], [
      ...receivables.byCategory.filter(row => row.openCount > 0),
      { ...receivables, total: true },
    ].map(row => [
      text(row.total ? 'Total' : category(row)), number(row.openCount), money(row.outstandingAmount),
      number(row.overdueCount), money(row.overdueAmount),
    ]), today),
    payables && indicators('A pagar', [
      ['Em aberto', money(payables.outstandingAmount)], ['Despesas em aberto', number(payables.openCount)],
      ['Já venceu', money(payables.overdueAmount)], ['Despesas vencidas', number(payables.overdueCount)],
    ], today),
  ];
}

function salesSections({ sales, products, dayUse, consumption }) {
  const anonymous = consumption?.anonymous;

  return [
    indicators('Resumo das vendas', [
      ['Vendido', money(sales.netAmount)], ['Valor antes dos descontos', money(sales.grossAmount)],
      ['Descontos', money(sales.discountAmount)], ['Vendas fechadas', number(sales.closedCount)],
      ['Ticket médio', money(sales.averageTicket)],
    ], 'Pela data em que a comanda ou venda foi fechada. Inclui o que ainda não foi pago.'),
    section('Vendas por dia', ['Dia', 'Vendas', 'Descontos', 'Vendido', 'Ticket médio'], sales.byDay.map(row => [
      date(row.day), number(row.closedCount), money(row.discountAmount), money(row.netAmount), money(row.averageTicket),
    ]), 'Somente os dias com venda.'),
    section('Comandas e diretas', ['Tipo', 'Vendas', 'Descontos', 'Vendido', 'Ticket médio'], sales.byKind.map(row => [
      text(saleKindLabel[row.kind] ?? row.kind), number(row.closedCount), money(row.discountAmount), money(row.netAmount), money(row.averageTicket),
    ])),
    section('Produtos mais vendidos', ['Produto', 'Quantidade', 'Unidade', 'Vendas', 'Descontos', 'Valor'], products.items.map(row => [
      text(row.name), quantity(row.quantity), text(row.unit), number(row.orderCount), money(row.allocatedDiscountAmount), money(row.attributedNetAmount),
    ]), products.truncated ? `Lista limitada aos ${products.limit} mais vendidos, de ${products.totalProductGroups}.` : 'Em ordem de quantidade.'),
    dayUse.orderCount > 0 && section('Day Use', ['Data de uso', 'Participantes', 'Vendas', 'Valor'], [
      ...dayUse.byUsageDate.map(row => [date(row.date), number(row.participants), number(row.orderCount), money(row.attributedNetAmount)]),
      [text('Total'), number(dayUse.participants), number(dayUse.orderCount), money(dayUse.attributedNetAmount)],
    ], 'Quem veio mais de uma vez conta em cada vez.'),
    consumption && section('Consumo por pessoa', ['Cliente', 'Vendas', 'Consumo'], [
      ...consumption.clients.map(row => [text(row.name), number(row.orderCount), money(row.netAmount)]),
      ...(anonymous.shareCount > 0 ? [[text('Sem cliente identificado'), number(anonymous.orderCount), money(anonymous.netAmount)]] : []),
    ], `Quem consumiu, conforme a divisão da conta. Pode não ser quem pagou.${
      consumption.truncated ? ` Lista limitada aos ${consumption.limit} maiores, de ${consumption.identifiedClientCount}.` : ''}`),
  ];
}

function courts({ schedule, reservations, billing, receipts, coverage }) {
  const { totals } = schedule;
  const billed = new Map(billing?.byCourt.map(row => [row.courtId, row]));
  const received = new Map(receipts?.byCourt.map(row => [row.courtId, row]));
  // A API não consegue contar associações e aulas de dias passados.
  const recurring = value => (value === null ? text('Não disponível') : minutes(value));
  const totalRecurring = value => (coverage.recurringFrom ? minutes(value) : text('Não disponível'));

  return [
    indicators('Resumo das quadras', [
      ['Horas agendadas', minutes(totals.scheduledMinutes)],
      ['Horas de reservas avulsas', minutes(totals.reservationMinutes)],
      ['Horas de associações', totalRecurring(totals.associationMinutes)],
      ['Horas de aulas', totalRecurring(totals.lessonMinutes)],
      ['Horas sobrepostas, contadas uma vez', minutes(totals.overlapMinutes)],
      ['Reservas avulsas', number(reservations.activeCount)],
      ['Reservas canceladas', number(reservations.canceledCount)],
      ['Aluguéis combinados', money(reservations.scheduledAmount)],
      billing && ['Aluguel cobrado, pela data da reserva', money(billing.billedAmount)],
      billing && ['Falta receber dessas cobranças hoje', money(billing.outstandingAmount)],
      receipts && ['Aluguel recebido, pela data do pagamento', money(receipts.netAmount)],
    ], 'Horário agendado não quer dizer que as pessoas compareceram. Day Use não ocupa quadra.'),
    section('Por quadra', [
      'Quadra', 'Agendado', 'Reservas', 'Canceladas', billing && 'Aluguel cobrado', receipts && 'Aluguel recebido',
    ].filter(Boolean), schedule.byCourt.map(row => [
      text(row.active ? row.name : `${row.name} (inativa)`), minutes(row.scheduledMinutes),
      number(row.reservations.activeCount), number(row.reservations.canceledCount),
      billing && money(billed.get(row.courtId)?.billedAmount ?? '0.00'),
      receipts && money(received.get(row.courtId)?.netAmount ?? '0.00'),
    ].filter(Boolean))),
    section('Horas por dia', ['Dia', 'Agendado', 'Reservas', 'Associações', 'Aulas'], schedule.daily.map(row => [
      date(row.date), minutes(row.scheduledMinutes), minutes(row.reservationMinutes),
      recurring(row.associationMinutes), recurring(row.lessonMinutes),
    ])),
    section('Horas por horário', ['Horário', 'Agendado'], schedule.hourly.filter(row => row.scheduledMinutes > 0).map(row => [
      text(`Das ${row.hour}h às ${row.hour + 1}h`), minutes(row.scheduledMinutes),
    ])),
    section('Horas por dia da semana', ['Dia da semana', 'Dias no período', 'Agendado'], schedule.weekdays.filter(row => row.days > 0).map(row => [
      text(weekDays[row.weekDay]), number(row.days), minutes(row.scheduledMinutes),
    ])),
  ];
}

function links(name, data, today, groupLabel) {
  return [
    indicators(name, [
      ['Pessoas ativas', number(data.activePeople)], ['Vínculos ativos', number(data.activeLinks)],
      ['Começaram no período', number(data.startedInPeriod)], ['Começam depois de hoje', number(data.scheduledLinks)],
      ['Já terminaram', number(data.endedLinks)], ['Cancelados', number(data.canceledLinks)],
    ], `Situação de ${formatDateOnly(today)}.`),
    ...[[groupLabel, data.byGroup], ['plano', data.byPlan]].map(([label, rows]) => section(
      `${name} por ${label}`, [label[0].toUpperCase() + label.slice(1), 'Pessoas ativas'],
      rows.map(row => [text(row.name), number(row.activePeople)])
    )),
  ];
}

function people(report) {
  const { clients, associations, lessons, combined, debts, monthlyCharges, monthlyReceipts } = report;
  const today = `Posição de ${formatDateOnly(report.asOf)}. Não muda com o período.`;

  return [
    debts && section('Em aberto por tipo', ['Tipo', 'Cobranças', 'Em aberto', 'Pessoas em atraso', 'Em atraso'], [
      ...debts.byCategory.filter(row => row.openCount > 0), { ...debts, total: true },
    ].map(row => [
      text(row.total ? 'Total' : category(row)), number(row.openCount), money(row.outstandingAmount),
      number(row.overdueClients), money(row.overdueAmount),
    ]), today),
    debts?.ranking && section('Clientes em atraso', ['Cliente', 'Vencidas', 'Mais antiga', 'Em atraso'], debts.ranking.map(row => [
      text(row.name), number(row.overdueCount), date(row.oldestDueDate), money(row.overdueAmount),
    ]), debts.ranking.length === debts.rankingLimit ? `${today} Lista limitada às ${debts.rankingLimit} maiores dívidas.` : today),
    monthlyCharges && section('Mensalidades cobradas', ['Tipo', 'Mensalidades', 'Cobrado', 'Pago', 'Falta receber', 'Já venceu'], [
      ...monthlyCharges.byCategory, { ...monthlyCharges, total: true },
    ].map(row => [
      text(row.total ? 'Total' : category(row)), number(row.chargeCount), money(row.billedAmount),
      money(row.paidAmount), money(row.outstandingAmount), money(row.overdueAmount),
    ]), 'Pelo mês a que a mensalidade se refere.'),
    monthlyReceipts && movement('Mensalidades recebidas', 'Tipo',
      [...monthlyReceipts.byCategory, { ...monthlyReceipts, total: true }], row => (row.total ? 'Total' : category(row))),
    ...(associations ? links('Associados', associations, report.asOf, 'grupo') : []),
    ...(lessons ? links('Alunos', lessons, report.asOf, 'turma') : []),
    combined && indicators('Associados e alunos', [['Pessoas ativas', number(combined.activePeople)]], 'Quem está nas duas listas conta uma vez.'),
    clients && indicators('Clientes cadastrados', [
      ['Novos no período', number(clients.newCount)], ['Ativos hoje', number(clients.activeCount)],
      ['Inativos hoje', number(clients.inactiveCount)], ['Total', number(clients.totalCount)],
    ]),
    clients?.newCount > 0 && section('Novos clientes por dia', ['Dia', 'Novos clientes'],
      clients.daily.map(row => [date(row.date), number(row.count)])),
  ];
}

const builders = { financial, sales: salesSections, courts, people };

// arena: nome da arena. court: nome da quadra filtrada, quando houver.
export function reportDocument(tab, report, { arena, court, now = new Date() }) {
  return {
    title: `Relatório: ${tab.label}`,
    arena,
    period: `Período: ${periodLabel(report.period)}${court ? `. Quadra: ${court}` : ''}`,
    generated: `Gerado em ${formatDateTime(now)}`,
    notes: tab.kind === 'courts' ? [
      courtCoverageText(report.period, report.coverage),
      report.coverage.operatingHoursConfigured ? '' : 'Sem percentual de ocupação, porque o horário de funcionamento da arena não está cadastrado.',
    ].filter(Boolean) : [],
    sections: builders[tab.kind](report).filter(Boolean),
  };
}
