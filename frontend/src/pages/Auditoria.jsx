import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';

import arenaService from '../services/arenaService.js';
import { clientPath } from '../routes/paths.js';
import { hasPermission } from '../utils/permissoes.js';
import {
  auditActions, auditActor, auditEntities, auditHighlight, describeAudit, groupAuditByDay,
} from '../utils/auditoria.js';

import PaginacaoLista from '../components/PaginacaoLista.jsx';
import { FiltroSituacao } from '../components/financeiro/ListaContas.jsx';

import '../components/financeiro/financeiro.css';
import '../components/cadastros/cadastros.css';
import './Auditoria.css';

const allRecords = { page: 1, entity: '', action: '' };

export default function Auditoria({ user }) {
  const canOpenClient = hasPermission(user, 'clients.read');

  const [query, setQuery] = useState(allRecords);
  const [events, setEvents] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);

    arenaService.listAudit(query.page, query.entity, query.action)
      .then(result => {
        if (!active) return;
        setEvents(result.events);
        setHasMore(result.hasMore);
      })
      .catch(() => {
        if (!active) return;
        setEvents([]);
        setHasMore(false);
        setFailed(true);
      })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [query]);

  const filtered = Boolean(query.entity || query.action);
  const filter = change => setQuery(previous => ({ ...previous, ...change, page: 1 }));
  const refresh = () => setQuery(previous => ({ ...previous }));

  return (
    <div className="record-page audit-page">
      <div className="audit-filters">
        <FiltroSituacao label="Operação" options={auditActions} value={query.action} onChange={action => filter({ action })} />
        <div className="audit-area">
          <select aria-label="Área do sistema" value={query.entity} onChange={event => filter({ entity: event.target.value })}>
            <option value="">Todas as áreas</option>
            {auditEntities.map(([area, options]) => (
              <optgroup key={area} label={area}>
                {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </optgroup>
            ))}
          </select>
          <button type="button" className="secondary bill-icon-button" aria-label="Atualizar" disabled={loading} onClick={refresh}>
            <RefreshCw size={17} />
          </button>
        </div>
      </div>

      <section className="bill-card" aria-label="Registros de auditoria" aria-busy={loading}>
        {loading ? (
          <p className="financial-empty" role="status">Carregando...</p>
        ) : failed ? (
          <div className="financial-empty">
            <strong>A lista não carregou</strong>
            <p role="alert">Verifique a conexão.</p>
            <button type="button" className="secondary" onClick={refresh}>Tentar de novo</button>
          </div>
        ) : events.length === 0 ? (
          <div className="financial-empty">
            <strong>Nenhum registro encontrado</strong>
            <p>{filtered ? 'Não há operações com estes filtros.' : 'As operações da arena aparecem aqui.'}</p>
            {filtered && <button type="button" className="secondary" onClick={() => setQuery(allRecords)}>Limpar filtros</button>}
          </div>
        ) : groupAuditByDay(events).map(day => (
          <div className="audit-day" key={day.key}>
            <h2>{day.label}</h2>
            <ul>
              {day.events.map(event => {
                const highlight = auditHighlight(event.action);
                return (
                  <li key={event.id}>
                    <time dateTime={event.createdAt}>
                      {new Date(event.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </time>
                    <div>
                      <p><strong>{auditActor(event)}</strong> {describeAudit(event)}</p>
                      {event.reason && <p className="audit-reason">{event.reason}</p>}
                    </div>
                    {highlight && <span className="status-badge status-badge--warning">{highlight}</span>}
                    {event.entity === 'Client' && event.entityId && canOpenClient && (
                      <Link to={clientPath(event.entityId)}>Abrir ficha</Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {!failed && (query.page > 1 || hasMore) && (
          <PaginacaoLista page={query.page} hasMore={hasMore} loading={loading} onPageChange={page => setQuery(previous => ({ ...previous, page }))} />
        )}
      </section>
    </div>
  );
}
