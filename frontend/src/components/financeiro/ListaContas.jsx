import React from 'react';
import { AlertCircle, ChevronRight, RefreshCw, Search, SlidersHorizontal, Wallet, X } from 'lucide-react';

import './contas.css';
import StatusBadge from '../StatusBadge.jsx';
import PaginacaoLista from '../PaginacaoLista.jsx';
import { chargeStatusLabel, dueText, formatCurrency } from '../../utils/financeiro.js';

// Partes comuns de Contas a receber e Contas a pagar.

export function ResumoContas({ label, amount, overdueAmount, loading, error }) {
  const overdue = !loading && !error && /[1-9]/.test(String(overdueAmount ?? ''));

  return (
    <div className="bill-summary" role="region" aria-label="Resumo" aria-busy={loading}>
      <div>
        <span>{label}</span>
        <strong>{loading || error ? '—' : formatCurrency(amount)}</strong>
      </div>
      {overdue && (
        <p className="bill-summary-overdue">
          <AlertCircle size={17} aria-hidden="true" />
          <span><strong>{formatCurrency(overdueAmount)}</strong> já venceram</span>
        </p>
      )}
      {error && <p className="bill-summary-error" role="alert">{error}</p>}
    </div>
  );
}

export function FiltroSituacao({ label = 'Situação', options, value, onChange, disabled = false }) {
  return (
    <div className="bill-chips" role="group" aria-label={label}>
      {options.map(option => (
        <button
          type="button"
          key={option.value}
          aria-pressed={value === option.value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {option.count != null && <span>{Number(option.count).toLocaleString('pt-BR')}</span>}
        </button>
      ))}
    </div>
  );
}

export function BuscaContas({
  placeholder,
  value,
  onChange,
  onSubmit,
  onClear,
  onRefresh,
  open,
  onToggle,
  activeCount = 0,
  busy = false,
  children,
}) {
  return (
    <form className="bill-search" onSubmit={onSubmit}>
      <div className="bill-search-field">
        <input
          name="search"
          aria-label={placeholder}
          placeholder={placeholder}
          value={value}
          maxLength={120}
          onChange={onChange}
        />
        <button type="submit" aria-label="Buscar" disabled={busy}><Search size={18} /></button>
      </div>
      {onToggle && (
        <button type="button" className="secondary" aria-expanded={open} onClick={onToggle}>
          <SlidersHorizontal size={17} aria-hidden="true" />
          Filtros{activeCount > 0 && ` (${activeCount})`}
        </button>
      )}
      <button type="button" className="secondary bill-icon-button" aria-label="Atualizar" disabled={busy} onClick={onRefresh}>
        <RefreshCw size={17} />
      </button>
      {open && (
        <div className="bill-search-panel">
          {children}
          <div className="financial-actions">
            <button type="submit" disabled={busy}>Aplicar filtros</button>
            <button type="button" className="secondary" disabled={busy} onClick={onClear}><X size={16} aria-hidden="true" /> Limpar</button>
          </div>
        </div>
      )}
    </form>
  );
}

export function BarraSelecao({ count, singular, plural, total, children }) {
  return (
    <div className="bill-selection">
      <div role="status">
        <span>{count} {count === 1 ? singular : plural}</span>
        <strong>{formatCurrency(total)}</strong>
      </div>
      <div>{children}</div>
    </div>
  );
}

// Cada linha mostra o que decide a ação: quem, quando vence e quanto falta.
// Valor original, competência e demais dados ficam nos detalhes.

export default function ListaContas({
  label,
  items,
  loading,
  error = false,
  emptyTitle,
  emptyText,
  describe,
  settledLabel,
  actionLabel,
  canAct,
  onAction,
  onDetails,
  selectedIds = [],
  onSelect,
  disabled = false,
  page,
  hasMore,
  onPage,
}) {
  return (
    <section className="bill-card" aria-label={label} aria-busy={loading}>
      {loading ? (
        <p className="financial-empty" role="status">Carregando...</p>
      ) : error ? (
        <p className="financial-empty">A lista não carregou. Toque em atualizar para tentar de novo.</p>
      ) : items.length === 0 ? (
        <div className="financial-empty"><strong>{emptyTitle}</strong><p>{emptyText}</p></div>
      ) : (
        <div>
          <ul className="bill-list">
            {items.map(item => {
              const { title, subtitle } = describe(item);
              const open = item.status === 'ACTIVE' && item.financialStatus !== 'PAID';
              const partial = item.financialStatus === 'PARTIAL';
              const actionable = canAct(item);

              return (
                <li key={item.id} className={selectedIds.includes(item.id) ? 'selected' : undefined}>
                  {onSelect && (
                    <label className="bill-check">
                      {actionable && (
                        <input
                          type="checkbox"
                          aria-label={`Selecionar ${title}, ${item.description}`}
                          disabled={disabled}
                          checked={selectedIds.includes(item.id)}
                          onChange={event => onSelect(item, event.target.checked)}
                        />
                      )}
                    </label>
                  )}
                  <button type="button" className="bill-main" onClick={() => onDetails(item)}>
                    <strong>{title}</strong>
                    <span>{subtitle}</span>
                    <span className="sr-only">Ver detalhes</span>
                  </button>
                  <span className={open && item.isOverdue ? 'bill-due overdue' : 'bill-due'}>
                    {dueText(item.dueDate, open)}
                  </span>
                  <span className="bill-status">
                    <StatusBadge status={item.financialStatus} label={chargeStatusLabel[item.financialStatus]} />
                  </span>
                  <span className="bill-amount">
                    <strong>{formatCurrency(open ? item.outstandingAmount : item.amount)}</strong>
                    {partial && <small>de {formatCurrency(item.amount)}</small>}
                    {item.financialStatus === 'PAID' && <small>{settledLabel}</small>}
                  </span>
                  <span className="bill-action">
                    {actionable
                      ? <button type="button" disabled={disabled} onClick={() => onAction(item)}><Wallet size={16} aria-hidden="true" /> {actionLabel}</button>
                      : <ChevronRight size={18} aria-hidden="true" />}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {!error && (page > 1 || hasMore) && (
        <PaginacaoLista page={page} hasMore={hasMore} loading={loading} onPageChange={onPage} />
      )}
    </section>
  );
}
