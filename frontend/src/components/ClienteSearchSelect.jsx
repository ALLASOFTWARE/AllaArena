import React, {
  useEffect,
  useState,
} from 'react';

import {
  Search,
  UserRound,
  X,
  ChevronDown,
} from 'lucide-react';

import './ClienteSearchSelect.css';
import clienteService from '../services/clienteService.js';

import CampoInput from './CampoInput.jsx';
import PaginacaoLista from './PaginacaoLista.jsx';

export default function ClienteSearchSelect({
  label = 'Cliente',
  value = null,
  onChange,
  disabled = false,
  activeOnly = true,
}) {
  const [open, setOpen] = useState(false);

  const [clients, setClients] = useState([]);

  const [search, setSearch] = useState('');

  const [appliedSearch, setAppliedSearch] =
    useState('');

  const [page, setPage] = useState(1);

  const [hasMore, setHasMore] = useState(false);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;

    let active = true;

    setLoading(true);
    setError('');

    clienteService
      .list(page, appliedSearch)
      .then(result => {
        if (!active) return;

        setClients(result.clients);
        setHasMore(result.hasMore);
      })
      .catch(() => {
        if (!active) return;

        setClients([]);
        setHasMore(false);
        setError(
          'Não foi possível consultar os clientes.'
        );
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    open,
    page,
    appliedSearch,
  ]);

  function handleSearch() {
    if (disabled || loading) return;

    setPage(1);
    setAppliedSearch(search.trim());
  }

  function selectClient(client) {
    onChange(client);

    setOpen(false);
  }

  const availableClients = activeOnly
    ? clients.filter(client => client.active)
    : clients;

  return (
    <div className="cliente-search-select">
      <span className="cliente-select-label">
        {label}
      </span>

      <div className="cliente-select-current">
        <button
          type="button"
          className="cliente-select-trigger"
          disabled={disabled}
          aria-expanded={open}
          onClick={() =>
            setOpen(previous => !previous)
          }
        >
          <UserRound size={18} />

          <span>
            {value?.name || 'Selecionar cliente'}
          </span>

          <ChevronDown size={17} />
        </button>

        {value && (
          <button
            type="button"
            className="secondary cliente-select-clear"
            aria-label="Remover cliente selecionado"
            disabled={disabled}
            onClick={() => onChange(null)}
          >
            <X size={17} />
          </button>
        )}
      </div>

      {open && (
        <div className="cliente-select-panel">
          <div className="cliente-select-search">
            <CampoInput
              label="Buscar cliente"
              value={search}
              placeholder="Nome, telefone ou CPF"
              maxLength={100}
              disabled={disabled}
              onChange={event =>
                setSearch(event.target.value)
              }
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleSearch();
                }
              }}
            />

            <button
              type="button"
              disabled={loading || disabled}
              onClick={handleSearch}
            >
              <Search size={17} />
              Buscar
            </button>
          </div>

          {error && (
            <p className="campo-erro" role="alert">
              {error}
            </p>
          )}

          {loading ? (
            <p>Carregando clientes...</p>
          ) : availableClients.length === 0 ? (
            <p>Nenhum cliente disponível nesta página.</p>
          ) : (
            <div className="cliente-select-results">
              {availableClients.map(client => (
                <button
                  type="button"
                  key={client.id}
                  className={
                    `cliente-select-item ${
                      value?.id === client.id
                        ? 'selected'
                        : ''
                    }`
                  }
                  disabled={disabled}
                  onClick={() => selectClient(client)}
                >
                  <UserRound size={20} />

                  <div>
                    <strong>{client.name}</strong>

                    <small>
                      {client.phone || 'Sem telefone'}
                    </small>
                  </div>
                </button>
              ))}
            </div>
          )}

          <PaginacaoLista
            page={page}
            hasMore={hasMore}
            loading={loading || disabled}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}