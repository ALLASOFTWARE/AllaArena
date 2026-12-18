import React, {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  Plus,
  Search,
  RefreshCw,
  Ban,
  X,
} from 'lucide-react';

import cobrancaService from '../services/cobrancaService.js';

import CampoInput from '../components/CampoInput.jsx';
import CampoSelect from '../components/CampoSelect.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';

import ClienteSearchSelect from '../components/ClienteSearchSelect.jsx';

import CadastroCobranca from '../components/financeiro/CadastroCobranca.jsx';
import CancelarCobranca from '../components/financeiro/CancelarCobranca.jsx';

import {
  hasPermission,
} from '../utils/permissoes.js';

import {
  formatCurrency,
  formatDateOnly,
  financialError,
  chargeCategoryLabel,
  chargeStatusLabel,
} from '../utils/financeiro.js';

const initialFilters = {
  search: '',
  category: '',
  status: 'ALL',
  from: '',
  to: '',
  clientId: '',
};

export default function ContasReceber({
  user,
  csrf,
}) {
  const canRead = hasPermission(
    user, 'charges.read'
  );

  const canReadClients = hasPermission(
    user, 'clients.read'
  );

  const canCreate = hasPermission(
    user, 'charges.create'
  );

  const canCancel = hasPermission(
    user, 'charges.cancel'
  );

  const [charges, setCharges] = useState([]);

  const [page, setPage] = useState(1);

  const [hasMore, setHasMore] = useState(false);

  const [filters, setFilters] = useState({
    ...initialFilters,
  });

  const [appliedFilters, setAppliedFilters] =
    useState({ ...initialFilters });

  const [filterClient, setFilterClient] =
    useState(null);

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const savingRef = useRef(false);

  const [message, setMessage] = useState(null);

  const [revision, setRevision] = useState(0);

  const [showCreate, setShowCreate] = useState(false);

  const [cancelTarget, setCancelTarget] =
    useState(null);

  // Consultar cobranças

  useEffect(() => {
    if (!canRead) return;

    let active = true;

    setLoading(true);

    cobrancaService
      .list({
        ...appliedFilters,
        page,
      })
      .then(result => {
        if (!active) return;

        setCharges(result.charges);
        setHasMore(result.hasMore);
      })
      .catch(error => {
        if (!active) return;

        setCharges([]);
        setHasMore(false);

        setMessage({
          type: 'error',
          text: financialError(
            error,
            'Não foi possível consultar as cobranças.'
          ),
        });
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
    canRead,
    page,
    appliedFilters,
    revision,
    user.arena.id,
  ]);

  function changeFilter(event) {
    const {
      name,
      value,
    } = event.target;

    setFilters(previous => ({
      ...previous,
      [name]: value,
    }));
  }

  function applyFilters(event) {
    event.preventDefault();

    if (
      filters.from &&
      filters.to &&
      filters.from > filters.to
    ) {
      setMessage({
        type: 'error',
        text: 'Informe um período válido.',
      });

      return;
    }

    setPage(1);

    setAppliedFilters({
      ...filters,

      clientId: filterClient?.id || '',
    });
  }

  function clearFilters() {
    setFilters({ ...initialFilters });

    setAppliedFilters({ ...initialFilters });

    setFilterClient(null);

    setPage(1);
  }

  async function runMutation(
    operation,
    successMessage
  ) {
    if (savingRef.current) return false;

    savingRef.current = true;

    setSaving(true);
    setMessage(null);

    try {
      await operation();

      setShowCreate(false);
      setCancelTarget(null);

      setPage(1);
      setRevision(previous => previous + 1);

      setMessage({
        type: 'success',
        text: successMessage,
      });

      return true;
    } catch (error) {
      setMessage({
        type: 'error',
        text: financialError(
          error,
          'Não foi possível confirmar a operação. Consulte o histórico antes de iniciar outra.'
        ),
      });

      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function createCharge(data) {
    return runMutation(
      () => cobrancaService.create(data, csrf),

      'Cobrança cadastrada com sucesso.'
    );
  }

  function cancelCharge(id, data) {
    return runMutation(
      () => cobrancaService.cancel(
        id,
        data,
        csrf
      ),

      'Cobrança cancelada com sucesso.'
    );
  }

  if (!canRead) {
    return (
      <p>
        Você não possui acesso às contas a receber.
      </p>
    );
  }

  return (
    <div className="financial-page">
      <div className="financial-toolbar">
        <button
          type="button"
          className="secondary"
          disabled={loading || saving}
          onClick={() =>
            setRevision(previous => previous + 1)
          }
        >
          <RefreshCw size={17} />
          Atualizar
        </button>

        {canCreate && canReadClients && (
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setCancelTarget(null);
              setShowCreate(true);
            }}
          >
            <Plus size={18} />
            Nova cobrança
          </button>
        )}
      </div>

      {canCreate && !canReadClients && (
        <p>
          Para cadastrar cobranças, solicite também
          a permissão de consulta de clientes.
        </p>
      )}

      {message && (
        <div
          className={`financial-feedback ${message.type}`}
          role="status"
        >
          {message.text}
        </div>
      )}

      {showCreate && canCreate && canReadClients && (
        <CadastroCobranca
          busy={saving}
          onSave={createCharge}
          onCancel={() => setShowCreate(false)}
        />
      )}

      {cancelTarget && canCancel && (
        <CancelarCobranca
          key={cancelTarget.id}
          charge={cancelTarget}
          busy={saving}
          onConfirm={cancelCharge}
          onCancel={() => setCancelTarget(null)}
        />
      )}

      <section>
        <h2>Filtros</h2>

        <form onSubmit={applyFilters}>
          <div className="financial-fields-grid">
            <CampoInput
              label="Buscar cobrança"
              name="search"
              placeholder="Cliente ou descrição"
              value={filters.search}
              maxLength={120}
              onChange={changeFilter}
            />

            <CampoSelect
              label="Situação"
              name="status"
              placeholder=""
              value={filters.status}
              onChange={changeFilter}
              options={[
                { value: 'ALL', label: 'Todas' },
                { value: 'OPEN', label: 'Em aberto' },
                { value: 'OVERDUE', label: 'Vencidas' },
                { value: 'CANCELED', label: 'Canceladas' },
              ]}
            />

            <CampoSelect
              label="Categoria"
              name="category"
              placeholder="Todas as categorias"
              value={filters.category}
              onChange={changeFilter}
              options={Object.entries(
                chargeCategoryLabel
              ).map(([value, label]) => ({
                value,
                label,
              }))}
            />

            <CampoInput
              label="Competência inicial"
              name="from"
              type="date"
              value={filters.from}
              onChange={changeFilter}
            />

            <CampoInput
              label="Competência final"
              name="to"
              type="date"
              value={filters.to}
              onChange={changeFilter}
            />
          </div>

          {canReadClients && (
            <ClienteSearchSelect
              label="Filtrar por cliente"
              value={filterClient}
              onChange={setFilterClient}
              activeOnly={false}
            />
          )}

          <div className="financial-actions">
            <button
              type="submit"
              disabled={loading || saving}
            >
              <Search size={17} />
              Filtrar
            </button>

            <button
              type="button"
              className="secondary"
              onClick={clearFilters}
              disabled={loading || saving}
            >
              <X size={17} />
              Limpar filtros
            </button>
          </div>
        </form>
      </section>

      <section>
        <h2>Contas a receber</h2>

        {loading ? (
          <p>Carregando cobranças...</p>
        ) : charges.length === 0 ? (
          <p className="financial-empty">
            Nenhuma cobrança encontrada.
          </p>
        ) : (
          <div className="financial-table-wrapper">
            <table className="financial-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Descrição</th>
                  <th>Categoria</th>
                  <th>Competência</th>
                  <th>Vencimento</th>
                  <th>Valor</th>
                  <th>Recebido</th>
                  <th>Saldo</th>
                  <th>Situação</th>
                  <th>Ações</th>
                </tr>
              </thead>

              <tbody>
                {charges.map(charge => (
                  <tr key={charge.id}>
                    <td>
                      {charge.client?.name || '—'}
                    </td>

                    <td>{charge.description}</td>

                    <td>
                      {chargeCategoryLabel[
                        charge.category
                      ]}
                    </td>

                    <td>
                      {formatDateOnly(
                        charge.competenceDate
                      )}
                    </td>

                    <td>
                      {formatDateOnly(
                        charge.dueDate
                      )}
                    </td>

                    <td>
                      {formatCurrency(charge.amount)}
                    </td>

                    <td>
                      {formatCurrency(
                        charge.paidAmount
                      )}
                    </td>

                    <td>
                      <strong>
                        {formatCurrency(
                          charge.outstandingAmount
                        )}
                      </strong>
                    </td>

                    <td>
                      <StatusBadge
                        status={
                          charge.financialStatus === 'PAID'
                            ? 'ACTIVE'
                            : charge.financialStatus
                        }
                        label={
                          chargeStatusLabel[
                            charge.financialStatus
                          ]
                        }
                      />
                    </td>

                    <td>
                      {canCancel &&
                        charge.status !== 'CANCELED' &&
                        charge.originKind === 'MANUAL' && (
                          <button
                            type="button"
                            className="secondary"
                            disabled={saving}
                            onClick={() => {
                              setShowCreate(false);
                              setCancelTarget(charge);
                            }}
                          >
                            <Ban size={16} />
                            Cancelar
                          </button>
                        )}

                      {charge.status === 'CANCELED' && (
                        <small title={charge.cancelReason}>
                          Cancelada
                        </small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginacaoLista
          page={page}
          hasMore={hasMore}
          loading={loading}
          onPageChange={setPage}
        />
      </section>
    </div>
  );
}