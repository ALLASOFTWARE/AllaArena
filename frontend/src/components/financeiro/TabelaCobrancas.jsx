import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal, Eye, Ban, Wallet } from 'lucide-react';
import StatusBadge from '../StatusBadge.jsx';
import PaginacaoLista from '../PaginacaoLista.jsx';
import { formatCurrency, formatDateOnly, chargeStatusLabel } from '../../utils/financeiro.js';

export default function TabelaCobrancas({ charges, selected, canReceive, canCancel, disabled, loading, page, hasMore, onPage, onSelect, onDetails, onReceive, onCancel }) {
  const [menu, setMenu] = useState(null);
  useEffect(() => {
    if (!menu) return;
    const close = event => { if (event.type !== 'keydown' || event.key === 'Escape') setMenu(null); };
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', close);
    return () => { window.removeEventListener('click', close); window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); window.removeEventListener('keydown', close); };
  }, [menu]);
  return <section className="receivables-table-card" aria-label="Lista de cobranças">
    {loading ? <p className="financial-empty">Carregando cobranças...</p> : charges.length === 0 ? <div className="financial-empty"><strong>Nenhuma cobrança encontrada</strong><p>Ajuste os filtros ou cadastre uma nova cobrança.</p></div> : <div className="financial-table-wrapper"><table className="financial-table receivables-table">
      <thead><tr>{canReceive && <th><span className="sr-only">Selecionar</span></th>}<th>Cliente e descrição</th><th>Vencimento</th><th className="money">Valor original</th><th className="money">Recebido</th><th className="money">Saldo</th><th>Situação</th><th><span className="sr-only">Ações</span></th></tr></thead>
      <tbody>{charges.map(charge => {
        const eligible = charge.status === 'ACTIVE' && charge.financialStatus !== 'PAID';
        return <tr key={charge.id}>
          {canReceive && <td data-label="Selecionar"><input type="checkbox" aria-label={`Selecionar ${charge.description}`} disabled={disabled || !eligible} checked={selected.some(item => item.id === charge.id)} onChange={event => onSelect(charge, event.target.checked)} /></td>}
          <td data-label="Cliente"><strong>{charge.client?.name || 'Sem cliente'}</strong><small className="receivables-description">{charge.description}</small></td>
          <td data-label="Vencimento">{formatDateOnly(charge.dueDate)}</td>
          <td data-label="Valor original" className="money mobile-detail-only">{formatCurrency(charge.amount)}</td>
          <td data-label="Recebido" className="money mobile-detail-only">{formatCurrency(charge.paidAmount)}</td>
          <td data-label="Saldo" className="money"><strong>{formatCurrency(charge.outstandingAmount)}</strong></td>
          <td data-label="Situação"><StatusBadge status={charge.financialStatus} label={chargeStatusLabel[charge.financialStatus]} />{charge.isOverdue && charge.financialStatus === 'PARTIAL' && <small className="payment-overdue">Saldo vencido</small>}</td>
          <td data-label="Ações" className="charge-menu-cell">{canReceive && eligible && <button type="button" className="receivables-mobile-receive" disabled={disabled} onClick={() => onReceive(charge)}><Wallet size={16}/> Receber</button>}<button type="button" className="secondary charge-menu-toggle" aria-label={`Ações para ${charge.description}`} aria-expanded={menu?.id === charge.id} onClick={event => { event.stopPropagation(); const rect = event.currentTarget.getBoundingClientRect(); setMenu(menu?.id === charge.id ? null : { id: charge.id, top: Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - 140)), left: Math.max(8, rect.right - 155) }); }}><MoreHorizontal size={19}/></button>
            {menu?.id === charge.id && createPortal(<div className="charge-menu" style={{ top: menu.top, left: menu.left }} onClick={event => event.stopPropagation()}><button type="button" onClick={() => { setMenu(null); onDetails(charge); }}><Eye size={15}/> Detalhes</button>
            {canReceive && eligible && <button type="button" disabled={disabled} onClick={() => { setMenu(null); onReceive(charge); }}><Wallet size={15}/> Receber</button>}
            {canCancel && charge.status === 'ACTIVE' && charge.paidAmount === '0.00' && charge.originKind === 'MANUAL' && <button type="button" disabled={disabled} onClick={() => { setMenu(null); onCancel(charge); }}><Ban size={15}/> Cancelar</button>}</div>, document.body)}
          </td>
        </tr>;
      })}</tbody>
    </table></div>}
    <PaginacaoLista page={page} hasMore={hasMore} loading={loading} onPageChange={onPage}/>
  </section>;
}
