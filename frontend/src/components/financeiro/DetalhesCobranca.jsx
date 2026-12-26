import React from 'react';
import { Ban, Wallet, X } from 'lucide-react';
import { chargeCategoryLabel, chargeStatusLabel, formatCurrency, formatDateOnly } from '../../utils/financeiro.js';

export default function DetalhesCobranca({ charge, onClose, onCancel, onReceive }) {
  const fields = [['Cliente', charge.client?.name || 'Sem cliente'], ['Descrição', charge.description], ['Categoria', chargeCategoryLabel[charge.category]], ['Competência', formatDateOnly(charge.competenceDate)], ['Vencimento', formatDateOnly(charge.dueDate)], ['Valor original', formatCurrency(charge.amount)], ['Recebido', formatCurrency(charge.paidAmount)], ['Saldo', formatCurrency(charge.outstandingAmount)], ['Situação', chargeStatusLabel[charge.financialStatus]], ...(charge.cancelReason ? [['Motivo do cancelamento', charge.cancelReason]] : [])];
  return <section className="financial-form-card"><h2>Detalhes da cobrança</h2><dl className="charge-details">{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><div className="financial-actions">{!onCancel && !onReceive && <button type="button" className="secondary" onClick={onClose}><X size={17}/> Fechar</button>}{onCancel && <button type="button" className="secondary" onClick={onCancel}><Ban size={17}/> Cancelar cobrança</button>}{onReceive && <button type="button" onClick={onReceive}><Wallet size={17}/> Receber</button>}</div></section>;
}
