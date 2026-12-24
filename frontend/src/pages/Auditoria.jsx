
import React, { useEffect, useState } from 'react';

import arenaService from '../services/arenaService.js';

import CampoSelect from '../components/CampoSelect.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';

import { hasPermission } from '../utils/permissoes.js';

const entityLabel = {
  Client: 'Cliente',
  AssociationPlan: 'Plano de associação',
  AssociationGroup: 'Grupo de associação',
  AssociationMember: 'Associado',
  User: 'Usuário',
  Role: 'Perfil',
  Arena: 'Arena',
  Subscription: 'Assinatura',
  UserSession: 'Sessão',
  DiningTable: 'Mesa',
  SalesItemTransfer: 'Transferência de item',
  SalesCorrection: 'Correção de venda',
  SalesOrder: 'Comanda ou venda',
  SalesOrderItem: 'Item de comanda',
  StockMovement: 'Movimentação de estoque',
  Charge: 'Cobrança',
  Payment: 'Recebimento',
};

const actionLabel = {
  CREATE: 'Cadastro',
  UPDATE: 'Atualização',
  CLOSE: 'Fechamento',
  CANCEL: 'Cancelamento',
  REVERSE: 'Estorno',
  DISCOUNT: 'Desconto',
  TRANSFER: 'Transferência',
  REOPEN: 'Reabertura',
  UPDATE_PROFILE: 'Atualização de dados',
  UPDATE_ACCESS: 'Alteração de acesso',
  UPDATE_PERMISSIONS: 'Alteração de permissão',
  UPDATE_ROLE_PERMISSIONS: 'Alteração de perfil',
  CREATE_ROLE: 'Cadastro de perfil',
  LOGIN: 'Entrada',
  LOGOUT: 'Saída',
  PASSWORD_CHANGE: 'Alteração de senha',
  PASSWORD_RESET: 'Redefinição de senha',
  PASSWORD_RESET_REQUEST: 'Solicitação de recuperação',
};

const entityOptions = [
  { value: '', label: 'Todos' },
  { value: 'Client', label: 'Clientes' },
  { value: 'AssociationPlan', label: 'Planos de associação' },
  { value: 'AssociationGroup', label: 'Grupos de associação' },
  { value: 'AssociationMember', label: 'Associados' },
  { value: 'User', label: 'Usuários' },
  { value: 'Role', label: 'Perfis' },
  { value: 'Arena', label: 'Arena' },
  { value: 'Subscription', label: 'Assinaturas' },
  { value: 'SalesOrder', label: 'Comandas e vendas' },
  { value: 'SalesItemTransfer', label: 'Transferências de itens' },
  { value: 'SalesCorrection', label: 'Correções de vendas' },
  { value: 'DiningTable', label: 'Mesas' },
  { value: 'SalesOrderItem', label: 'Itens de comandas' },
];

function formatAction(action) {
  return (
    actionLabel[action] ||
    (action?.startsWith('SUBSCRIPTION_')
      ? 'Alteração de assinatura'
      : 'Operação')
  );
}

export default function Auditoria({ user }) {
  const canAudit = hasPermission(user, 'audit.read');

  const [events, setEvents] = useState([]);

  const [entity, setEntity] = useState('');
  const [appliedEntity, setAppliedEntity] = useState('');

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const [loading, setLoading] = useState(canAudit);
  const [message, setMessage] = useState('');

  // Carregar registros

  async function loadAudit(
    targetPage = page,
    selectedEntity = appliedEntity
  ) {
    if (!canAudit) return;

    setLoading(true);
    setMessage('');

    try {
      const result = await arenaService.listAudit(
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
    if (canAudit) {
      loadAudit(1, '');
    }
  }, [user.id, user.arena.id, canAudit]);

  // Filtrar registros

  function handleFilter(event) {
    event.preventDefault();

    loadAudit(1, entity);
  }

  if (!canAudit) {
    return (
      <section>
        <h2>Acesso negado</h2>

        <p>
          Você não possui permissão para consultar
          a auditoria.
        </p>
      </section>
    );
  }

  return (
    <>
      <section>
        <h2>Auditoria</h2>

        <p>
          Consulte o histórico de operações realizadas
          na arena.
        </p>

        <form onSubmit={handleFilter}>
          <CampoSelect
            label="Tipo de registro"
            value={entity}
            options={entityOptions}
            placeholder=""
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
          <p>
            Não foi possível consultar os registros.
          </p>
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
                  'Registro'}

                {' — '}

                {['EXPENSE_RECURRENCE', 'MEMBERSHIP_RECURRENCE', 'LESSON_RECURRENCE'].includes(event.systemActor)
                  ? 'Sistema'
                  : event.user?.name ||
                    event.platformUser?.name ||
                    'Ator indisponível'}

                {' — '}

                {new Date(
                  event.createdAt
                ).toLocaleString('pt-BR')}

                {event.reason
                  ? ` — ${event.reason}`
                  : ''}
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

      <p role="status">{message}</p>
    </>
  );
}
