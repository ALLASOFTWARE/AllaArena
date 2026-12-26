import React from 'react';
import { ChevronRight } from 'lucide-react';

import '../financeiro/financeiro.css';
import '../financeiro/contas.css';
import './cadastros.css';
import Modal from '../Modal.jsx';
import PaginacaoLista from '../PaginacaoLista.jsx';

// Partes comuns de Associações e Aulas: abas, lista de uma linha por registro e detalhes.

export function Abas({ label, tabs, value, onChange }) {
  return (
    <div className="receivables-tabs record-tabs" role="group" aria-label={label}>
      {tabs.map(tab => (
        <button
          type="button"
          key={tab.value}
          className={value === tab.value ? 'active' : ''}
          aria-pressed={value === tab.value}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

// describe(item) devolve { title, subtitle, badge: { label, tone }, value, note, action }.
// O aviso só deve ser informado quando a situação foge do normal.
export default function ListaCadastros({
  label,
  items,
  loading,
  error,
  onRetry,
  emptyTitle,
  emptyText,
  describe,
  onOpen,
  page,
  hasMore,
  onPage,
}) {
  return (
    <section className="bill-card" aria-label={label} aria-busy={loading}>
      {loading ? (
        <p className="financial-empty" role="status">Carregando...</p>
      ) : error ? (
        <div className="financial-empty">
          <strong>A lista não carregou</strong>
          <p role="alert">{error}</p>
          <button type="button" className="secondary" onClick={onRetry}>Tentar de novo</button>
        </div>
      ) : items.length === 0 ? (
        <div className="financial-empty"><strong>{emptyTitle}</strong><p>{emptyText}</p></div>
      ) : (
        <ul className="record-list">
          {items.map(item => {
            const { title, subtitle, badge, value, note, action } = describe(item);
            const Icon = action?.icon;

            return (
              <li key={item.id}>
                <button type="button" className="bill-main" onClick={() => onOpen(item)}>
                  <strong>{title}</strong>
                  <span>{subtitle}</span>
                  <span className="sr-only">Ver detalhes</span>
                </button>
                <span className="record-state">
                  {badge && <span className={`status-badge status-badge--${badge.tone ?? 'neutral'}`}>{badge.label}</span>}
                </span>
                <span className="record-value">
                  {value && <strong>{value}</strong>}
                  {note && <small>{note}</small>}
                </span>
                <span className="bill-action">
                  {action ? (
                    <button type="button" className="secondary" aria-label={`${action.label}: ${title}`} disabled={action.disabled} onClick={action.onClick}>
                      <Icon size={16} aria-hidden="true" /> <span>{action.label}</span>
                    </button>
                  ) : <ChevronRight size={18} aria-hidden="true" />}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {!error && (page > 1 || hasMore) && (
        <PaginacaoLista page={page} hasMore={hasMore} loading={loading} onPageChange={onPage} />
      )}
    </section>
  );
}

export function DetalhesCadastro({ title, fields, onClose, children }) {
  return (
    <Modal title={title} onClose={onClose}>
      <dl className="charge-details">
        {fields.filter(([, value]) => value != null && value !== '').map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      <div className="financial-actions record-actions">{children}</div>
    </Modal>
  );
}
