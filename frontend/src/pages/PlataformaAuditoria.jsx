
import React, { useEffect, useState } from 'react';

import plataformaService from '../services/plataformaService.js';

import CampoSelect from '../components/CampoSelect.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';

const entityLabel = {
  Arena: 'Arena',
  SaasPlan: 'Plano',
  Subscription: 'Assinatura',
  PlatformUser: 'Usuário da plataforma',
};

const entityOptions = [
  { value: '', label: 'Todos' },
  { value: 'Arena', label: 'Arenas' },
  { value: 'SaasPlan', label: 'Planos' },
  { value: 'Subscription', label: 'Assinaturas' },
  {
    value: 'PlatformUser',
    label: 'Usuários da plataforma',
  },
];

const actionLabel = {
  CREATE: 'Cadastro',
  UPDATE: 'Atualização',
  LOGIN: 'Entrada',
  LOGOUT: 'Saída',
  PASSWORD_CHANGE: 'Alteração de senha',
  PASSWORD_RESET: 'Redefinição de senha',
  PASSWORD_RESET_REQUEST: 'Solicitação de recuperação',
};

function formatAction(action) {
  return (
    actionLabel[action] ||
    (action?.startsWith('SUBSCRIPTION_')
      ? 'Alteração de assinatura'
      : action || 'Operação')
  );
}

export default function PlataformaAuditoria() {
  const [events, setEvents] = useState([]);

  const [entity, setEntity] = useState('');
  const [appliedEntity, setAppliedEntity] =
    useState('');

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  // Carregar auditoria

  async function loadAudit(
    targetPage = page,
    selectedEntity = appliedEntity
  ) {
    setLoading(true);
    setMessage('');

    try {
      const result =
        await plataformaService.listAudit(
          targetPage,
          selectedEntity
        );

      setEvents(result.events);
      setPage(result.page);
      setHasMore(result.hasMore);
      setAppliedEntity(selectedEntity);
    } catch {
      setMessage(
        'Não foi possível carregar a auditoria.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAudit(1, '');
  }, []);

  // Filtrar registros

  function handleFilter(event) {
    event.preventDefault();

    if (loading) return;

    loadAudit(1, entity);
  }

  return (
    <section>
      <h2>Auditoria da plataforma</h2>

      <p>
        Consulte o histórico de operações
        realizadas na administração SaaS.
      </p>

      <form onSubmit={handleFilter}>
        <CampoSelect
          label="Tipo de registro"
          value={entity}
          options={entityOptions}
          placeholder=""
          disabled={loading}
          onChange={(event) =>
            setEntity(event.target.value)
          }
        />

        <button
          type="submit"
          disabled={loading}
        >
          Filtrar
        </button>
      </form>

      {loading ? (
        <p>Carregando registros...</p>
      ) : message ? (
        <>
          <p role="status">{message}</p>

          <button
            type="button"
            className="secondary"
            onClick={() => loadAudit()}
          >
            Tentar novamente
          </button>
        </>
      ) : events.length === 0 ? (
        <p>Nenhum registro encontrado.</p>
      ) : (
        <ul>
          {events.map((event) => (
            <li key={event.id}>
              <strong>
                {formatAction(event.action)}
              </strong>

              {' — '}

              {entityLabel[event.entity] ||
                event.entity ||
                'Registro'}

              <p>
                {new Date(
                  event.createdAt
                ).toLocaleString('pt-BR')}
              </p>

              {event.platformUser?.name && (
                <p>
                  Responsável:{' '}
                  {event.platformUser.name}
                </p>
              )}

              {event.reason && (
                <p>Motivo: {event.reason}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      <PaginacaoLista
        page={page}
        hasMore={hasMore}
        loading={loading}
        onPageChange={(targetPage) =>
          loadAudit(targetPage)
        }
      />
    </section>
  );
}
