import React from 'react';
import { formatCurrency } from '../../utils/financeiro.js';

export default function ResumoRecebimento({ total, change }) {
  return <div className="financial-context">
    <div><span>Total a receber</span><strong>{formatCurrency(total)}</strong></div>
    <div><span>Troco</span><strong>{formatCurrency(change)}</strong></div>
  </div>;
}
