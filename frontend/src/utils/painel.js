import { occupiesCourt, timeLabel } from './agenda.js';
import { formatCurrency } from './financeiro.js';

const count = (total, one, many) => `${total} ${total === 1 ? one : many}`;

const hasAmount = value => Number(value ?? 0) > 0;

// Pendências do painel, da mais urgente para o atendimento à menos urgente.
// Só entram dados que a API devolveu, ou seja, permitidos ao usuário.
export function attentionItems(data, { canReceive = false } = {}) {
  const items = [];

  if (canReceive && data.cash?.openCount === 0) {
    items.push({
      id: 'cash',
      page: 'cash',
      title: data.cash.scope === 'ALL'
        ? 'Nenhum caixa aberto' : 'Você não tem caixa aberto',
      detail: 'Abra um caixa para receber pagamentos.',
    });
  }

  if (data.receivables?.overdueCount > 0) {
    const included = [
      ['associações', data.membershipCharges?.overdueAmount],
      ['aulas', data.tuitionCharges?.overdueAmount],
    ].filter(([, amount]) => hasAmount(amount))
      .map(([label, amount]) => `${formatCurrency(amount)} de ${label}`);

    items.push({
      id: 'receivables',
      page: 'receivables',
      title: 'Contas a receber vencidas',
      detail: count(data.receivables.overdueCount, 'cobrança', 'cobranças') +
        (included.length ? `, com ${included.join(' e ')}` : ''),
      amount: data.receivables.overdueAmount,
    });
  }

  if (data.payables?.overdueCount > 0) {
    items.push({
      id: 'payables',
      page: 'payables',
      title: 'Contas a pagar vencidas',
      detail: count(data.payables.overdueCount, 'despesa', 'despesas'),
      amount: data.payables.overdueAmount,
    });
  }

  if (data.stock?.lowCount > 0) {
    const names = data.stock.alerts.slice(0, 3).map(item =>
      `${item.name} (${Number(item.quantity).toLocaleString('pt-BR')} ${item.unit})`);
    const others = data.stock.lowCount - names.length;

    items.push({
      id: 'stock',
      page: 'products',
      title: count(data.stock.lowCount,
        'produto com estoque baixo', 'produtos com estoque baixo'),
      detail: names.join(', ') + (others > 0 ? ` e mais ${others}` : ''),
    });
  }

  return items;
}

// Horários de hoje que ainda não terminaram, na ordem em que acontecem.
export function upcomingEvents(events, courts, minute) {
  return events
    .filter(event => occupiesCourt(event) && event.endMinute > minute)
    .sort((a, b) =>
      a.startMinute - b.startMinute || a.endMinute - b.endMinute)
    .map(event => ({
      key: `${event.kind}:${event.id}:${event.startMinute}`,
      name: event.name,
      time: `${timeLabel(event.startMinute)} – ${timeLabel(event.endMinute)}`,
      court: courts.find(court => court.id === event.courtId)?.name ?? '',
      now: event.startMinute <= minute,
    }));
}

export function tableOccupancy(tables) {
  const occupied = tables.filter(table => table.order).length;
  const free = tables.filter(table => table.active && !table.order).length;

  return { occupied, free };
}
