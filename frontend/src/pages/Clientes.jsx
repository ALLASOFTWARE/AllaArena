import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus, Search, X } from 'lucide-react';

import { clientPath } from '../routes/paths.js';
import clienteService from '../services/clienteService.js';
import { hasPermission } from '../utils/permissoes.js';
import { financialError } from '../utils/financeiro.js';
import { clientSearchTerm, formatPhone } from '../utils/clientes.js';

import FormCliente from '../components/clientes/FormCliente.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

import '../components/financeiro/financeiro.css';
import '../components/financeiro/contas.css';
import './Clientes.css';

function initials(name) {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words.at(-1) : '';
  return ([...words[0]][0] + ([...last][0] ?? '')).toUpperCase();
}

export default function Clientes({ user, csrf }) {
  const canRead = hasPermission(user, 'clients.read');
  const canWrite = hasPermission(user, 'clients.write');

  const [clients, setClients] = useState([]);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState({ term: '', page: 1, revision: 0 });
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(canRead);
  const [failed, setFailed] = useState(false);

  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [saved, setSaved] = useState(null);
  const savingRef = useRef(false);

  useEffect(() => {
    if (!canRead) return;

    let active = true;
    setLoading(true);
    setFailed(false);

    clienteService.list(query.page, query.term)
      .then(result => {
        if (!active) return;
        setClients(result.clients);
        setHasMore(result.hasMore);
      })
      .catch(() => {
        if (!active) return;
        setClients([]);
        setHasMore(false);
        setFailed(true);
      })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [canRead, user.id, user.arena.id, query]);

  function searchFor(term) {
    setSaved(null);
    setQuery(previous => ({ term: clientSearchTerm(term), page: 1, revision: previous.revision + 1 }));
  }

  function clearSearch() {
    setSearch('');
    searchFor('');
  }

  async function create(data) {
    if (!canWrite || savingRef.current) return;

    savingRef.current = true;
    setSaving(true);
    setFormError('');
    try {
      const result = await clienteService.create(data, csrf);
      setCreating(false);
      setSearch('');
      searchFor('');
      setSaved(result);
    } catch (error) {
      setFormError(error.detail === 'Dados inválidos'
        ? 'Confira os dados. O CPF e a data de nascimento precisam ser válidos.'
        : financialError(error, 'Não foi possível salvar o cliente. Confira a lista antes de tentar de novo.'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  if (!canRead && !canWrite) {
    return (
      <section>
        <h2>Acesso negado</h2>
        <p>Você não possui permissão para acessar os clientes.</p>
      </section>
    );
  }

  return (
    <div className="directory-page">
      {canWrite && (
        <button className="directory-primary" type="button" onClick={() => { setFormError(''); setCreating(true); }}>
          <Plus size={18} aria-hidden="true" /> Novo cliente
        </button>
      )}

      {saved && (
        <div className="financial-feedback success client-saved" role="status">
          <span>
            {saved.client.name} foi cadastrado na arena.
            {saved.possibleDuplicate && ' Atenção: há outro cliente com este telefone.'}
          </span>
          {canRead && <Link to={clientPath(saved.client.id)}>Abrir ficha</Link>}
        </div>
      )}

      {canRead && (
        <>
          <form className="bill-search" role="search" onSubmit={event => { event.preventDefault(); searchFor(search); }}>
            <div className="bill-search-field">
              <input
                aria-label="Buscar por nome, telefone ou CPF"
                placeholder="Buscar por nome, telefone ou CPF"
                value={search}
                maxLength={100}
                onChange={event => setSearch(event.target.value)}
              />
              {(search || query.term) && (
                <button type="button" aria-label="Limpar busca" onClick={clearSearch}><X size={18} /></button>
              )}
              <button type="submit" aria-label="Buscar" disabled={loading}><Search size={18} /></button>
            </div>
          </form>

          <section className="bill-card" aria-label="Lista de clientes" aria-busy={loading}>
            {loading ? (
              <p className="financial-empty" role="status">Carregando...</p>
            ) : failed ? (
              <div className="financial-empty">
                <strong>A lista não carregou</strong>
                <p>Verifique a conexão.</p>
                <button type="button" className="secondary" onClick={() => setQuery(previous => ({ ...previous, revision: previous.revision + 1 }))}>Tentar de novo</button>
              </div>
            ) : clients.length === 0 ? (
              <div className="financial-empty">
                <strong>{query.term ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado'}</strong>
                <p>{query.term ? 'Confira a busca ou cadastre um novo cliente.' : 'O primeiro cadastro aparece aqui.'}</p>
              </div>
            ) : (
              <ul className="client-list">
                {clients.map(client => (
                  <li key={client.id}>
                    <Link className="client-row" to={clientPath(client.id)}>
                      <span className="client-initials" aria-hidden="true">{initials(client.name)}</span>
                      <strong>{client.name}</strong>
                      <span className="client-phone">{formatPhone(client.phone)}</span>
                      {!client.active && <StatusBadge status={false} />}
                      <ChevronRight size={18} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {!failed && (query.page > 1 || hasMore) && (
              <PaginacaoLista page={query.page} hasMore={hasMore} loading={loading} onPageChange={page => setQuery(previous => ({ ...previous, page }))} />
            )}
          </section>
        </>
      )}

      {canWrite && creating && (
        <FormCliente busy={saving} error={formError} onSave={create} onClose={() => setCreating(false)} />
      )}
    </div>
  );
}
