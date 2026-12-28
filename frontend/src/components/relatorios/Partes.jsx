import React, { useState } from 'react';
import { Download } from 'lucide-react';

// Partes comuns dos relatórios: bloco, indicadores, barras e tabela.

function BotaoExportar({ exportar, section, name }) {
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    await exportar(section, name);
    setBusy(false);
  }

  return (
    <button type="button" className="secondary report-export" disabled={busy}
      aria-label={`Exportar ${name} em CSV`} onClick={run}>
      <Download size={16} aria-hidden="true" /> <span>{busy ? 'Exportando...' : 'Exportar'}</span>
    </button>
  );
}

// exportSection é o caminho da lista na resposta da API.
export function Bloco({ title, note, exportar, exportSection, exportName, children }) {
  return (
    <section className="bill-card report-block" aria-label={title}>
      <header>
        <div>
          <h2>{title}</h2>
          {note && <p>{note}</p>}
        </div>
        {exportSection && (
          <BotaoExportar exportar={exportar} section={exportSection} name={exportName ?? title.toLowerCase()} />
        )}
      </header>
      {children}
    </section>
  );
}

export function Vazio({ children }) {
  return <p className="report-empty">{children}</p>;
}

// items: { label, value, detail, tone }. Itens falsos são ignorados.
export function Indicadores({ items }) {
  return (
    <dl className="report-figures">
      {items.filter(Boolean).map(({ label, value, detail, tone }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <strong className={tone}>{value}</strong>
            {detail && <small>{detail}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// items: { key, label, note, value, size }. O valor está sempre escrito;
// a barra só compara os itens entre si.
export function Barras({ items, empty = 'Nada neste período.' }) {
  const max = Math.max(0, ...items.map(item => item.size));
  if (!items.length) return <Vazio>{empty}</Vazio>;

  return (
    <ul className="report-bars">
      {items.map(item => (
        <li key={item.key}>
          <span>{item.label}{item.note && <small>{item.note}</small>}</span>
          <strong>{item.value}</strong>
          <i aria-hidden="true">
            {item.size > 0 && <b style={{ width: `${(item.size / max) * 100}%` }} />}
          </i>
        </li>
      ))}
    </ul>
  );
}

// columns: { label, render, numeric }. No celular cada linha vira um bloco,
// por isso os papéis de tabela ficam explícitos.
export function Tabela({ label, columns, rows, rowKey, limit = 10, empty = 'Nada neste período.' }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <Vazio>{empty}</Vazio>;
  const visible = all ? rows : rows.slice(0, limit);

  return (
    <>
      <table className="report-table" role="table" aria-label={label}>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map(column => (
              <th key={column.label} role="columnheader" scope="col" className={column.numeric ? 'numeric' : undefined}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {visible.map(row => (
            <tr key={rowKey(row)} role="row">
              {columns.map((column, index) => (
                <td key={column.label} role={index ? 'cell' : 'rowheader'} data-label={column.label} className={column.numeric ? 'numeric' : undefined}>
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > limit && (
        <button type="button" className="secondary report-more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Ver menos' : `Ver todos (${rows.length})`}
        </button>
      )}
    </>
  );
}
