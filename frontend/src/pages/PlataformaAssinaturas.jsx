import Modal from '../components/Modal.jsx';

import React, {
  useEffect,
  useState,
  useRef,
} from 'react';

import plataformaService from '../services/plataformaService.js';

import CampoInput from '../components/CampoInput.jsx';
import CampoSelect from '../components/CampoSelect.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';

const statusLabel = {
  TRIAL: 'Em teste',
  ACTIVE: 'Ativa',
  OVERDUE: 'Vencida',
  SUSPENDED: 'Suspensa',
  CANCELED: 'Cancelada',
};

function formatCurrency(value) {
  return Number(value).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export default function PlataformaAssinaturas({
  csrf,
}) {
  // Arenas

  const [editingSubscription, setEditingSubscription] = useState(false);
  const [arenas, setArenas] = useState([]);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] =
    useState('');

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const [selected, setSelected] = useState('');
  const [editArenaName, setEditArenaName] =
    useState('');

  // Planos e assinaturas

  const [plans, setPlans] = useState([]);
  const [subscriptions, setSubscriptions] =
    useState([]);

  const [version, setVersion] = useState('');
  const [status, setStatus] = useState('TRIAL');
  const [dueDate, setDueDate] = useState('');

  // Controle da interface

  const [loadingArenas, setLoadingArenas] =
    useState(true);

  const [loadingPlans, setLoadingPlans] =
    useState(true);

  const [loadingSubscriptions, setLoadingSubscriptions] =
    useState(false);

  const [subscriptionsReady, setSubscriptionsReady] =
    useState(false);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const [arenaError, setArenaError] = useState('');
  const [planError, setPlanError] = useState('');
  const [subscriptionError, setSubscriptionError] =
    useState('');

  const subscriptionRequest = useRef(0);

  const currentArena = arenas.find(
    (arena) => arena.id === selected
  );

  const currentSubscription = subscriptions.find(
    (item) => !item.endedAt
  );

  const busy =
    saving ||
    loadingArenas ||
    loadingSubscriptions;

  // Limpar seleção

  function clearSelection() {
    subscriptionRequest.current += 1;

    setSelected('');
    setEditArenaName('');
    setSubscriptions([]);
    setSubscriptionsReady(false);
    setLoadingSubscriptions(false);
    setSubscriptionError('');

    setVersion('');
    setStatus('TRIAL');
    setDueDate('');
  }

  // Carregar arenas

  async function loadArenas(
    targetPage = page,
    term = appliedSearch
  ) {
    setLoadingArenas(true);
    setArenaError('');

    try {
      const result =
        await plataformaService.listArenas(
          targetPage,
          term
        );

      setArenas(result.arenas);
      setPage(result.page);
      setHasMore(result.hasMore);
      setAppliedSearch(term);

      if (
        selected &&
        !result.arenas.some(
          (arena) => arena.id === selected
        )
      ) {
        clearSelection();
      }
    } catch {
      setArenaError(
        'Não foi possível carregar as arenas.'
      );
    } finally {
      setLoadingArenas(false);
    }
  }

  // Carregar todas as páginas de planos

  async function loadPlans() {
    setLoadingPlans(true);
    setPlanError('');

    try {
      let currentPage = 1;
      let more = true;

      const allPlans = [];

      while (more) {
        const result =
          await plataformaService.listPlans(
            currentPage,
            ''
          );

        allPlans.push(...result.plans);

        more = result.hasMore;
        currentPage += 1;
      }

      setPlans(allPlans);
    } catch {
      setPlans([]);

      setPlanError(
        'Não foi possível carregar os planos.'
      );
    } finally {
      setLoadingPlans(false);
    }
  }

  // Carregar assinaturas de uma arena

  async function loadSubscriptions(arenaId) {
    const requestId =
      ++subscriptionRequest.current;

    setSubscriptions([]);
    setSubscriptionsReady(false);
    setSubscriptionError('');

    if (!arenaId) {
      setLoadingSubscriptions(false);
      return;
    }

    setLoadingSubscriptions(true);

    try {
      const result =
        await plataformaService.listSubscriptions(
          arenaId
        );

      if (
        requestId !== subscriptionRequest.current
      ) {
        return;
      }

      setSubscriptions(result.subscriptions);
      setSubscriptionsReady(true);
    } catch {
      if (
        requestId === subscriptionRequest.current
      ) {
        setSubscriptionError(
          'Não foi possível carregar as assinaturas.'
        );
      }
    } finally {
      if (
        requestId === subscriptionRequest.current
      ) {
        setLoadingSubscriptions(false);
      }
    }
  }

  // Carregamento inicial

  useEffect(() => {
    loadArenas(1, '');
    loadPlans();

    return () => {
      subscriptionRequest.current += 1;
    };
  }, []);

  // Buscar arena

  function handleSearch(event) {
    event.preventDefault();

    if (busy) return;

    setMessage('');

    clearSelection();

    loadArenas(1, search.trim());
  }

  // Selecionar arena

  function selectArena(id) {
    setMessage('');

    clearSelection();

    if (!id) return;

    const arena = arenas.find(
      (item) => item.id === id
    );

    if (!arena) return;

    setSelected(id);
    setEditArenaName(arena.name);

    loadSubscriptions(id);
  }

  // Atualizar arena

  async function updateArena(change) {
    if (!currentArena || busy) return;

    setSaving(true);
    setMessage('');

    try {
      await plataformaService.updateArena(
        currentArena.id,
        change,
        csrf
      );

      setMessage(
        'Arena atualizada com sucesso.'
      );

      await loadArenas();
    } catch {
      setMessage(
        'Não foi possível atualizar a arena.'
      );
    } finally {
      setSaving(false);
    }
  }

  function saveArenaName() {
    if (!editArenaName.trim()) {
      setMessage('Informe o nome da arena.');
      return;
    }

    updateArena({
      name: editArenaName.trim(),
    });
  }

  function toggleArenaStatus() {
    if (!currentArena) return;

    updateArena({
      active: !currentArena.active,
    });
  }

  // Criar ou substituir assinatura

  async function saveSubscription(event) {
    event.preventDefault();

    if (
      !currentArena ||
      busy ||
      loadingPlans ||
      !subscriptionsReady
    ) {
      return;
    }

    setMessage('');

    if (!version) {
      setMessage(
        'Selecione uma versão do plano.'
      );

      return;
    }

    const data = {
      versionId: version,
      status,
      dueDate: dueDate || null,
    };

    setSaving(true);

    try {
      if (currentSubscription) {
        await plataformaService.replaceSubscription(
          selected,
          currentSubscription.id,
          data,
          csrf
        );
      } else {
        await plataformaService.createSubscription(
          selected,
          data,
          csrf
        );
      }

      setVersion('');
      setStatus('TRIAL');
      setDueDate('');

      setMessage(
        'Assinatura salva com sucesso.'
      );

      await loadSubscriptions(selected);
    } catch {
      setMessage(
        'Não foi possível salvar a assinatura.'
      );
    } finally {
      setSaving(false);
    }
  }

  // Alterar situação da assinatura

  async function changeStatus(id, newStatus) {
    if (
      !currentArena ||
      busy ||
      !subscriptionsReady
    ) {
      return;
    }

    if (currentSubscription?.id !== id) return;

    setSaving(true);
    setMessage('');

    try {
      await plataformaService.updateSubscription(
        selected,
        id,
        { status: newStatus },
        csrf
      );

      setMessage(
        'Situação da assinatura atualizada.'
      );

      await loadSubscriptions(selected);
    } catch {
      setMessage(
        'Não foi possível alterar a assinatura.'
      );
    } finally {
      setSaving(false);
    }
  }

  // Opções de planos

  const versionOptions = plans.flatMap(
    (plan) =>
      (plan.versions || []).map((item) => ({
        value: item.id,
        label:
          `${plan.name} — ` +
          `${formatCurrency(item.amount)}`,
        disabled: !plan.active,
      }))
  );

  return (
    <>
      {/* Seleção de arena */}

      <section>
        <h2>Gerenciamento de assinaturas</h2>

        <p>
          Selecione uma arena para gerenciar
          seus dados e sua assinatura.
        </p>

        <form onSubmit={handleSearch}>
          <CampoInput
            label="Buscar arena"
            placeholder="Informe o nome da arena"
            maxLength={100}
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
          />

          <button
            type="submit"
            disabled={busy}
          >
            Buscar
          </button>
        </form>

        {arenaError && (
          <p role="status">{arenaError}</p>
        )}

        {loadingArenas && (
          <p>Carregando arenas...</p>
        )}

        <CampoSelect
          label="Arena"
          value={selected}
          disabled={busy || !!arenaError}
          options={arenas.map((arena) => ({
            value: arena.id,
            label: arena.name,
          }))}
          onChange={(event) =>
            selectArena(event.target.value)
          }
        />

        <PaginacaoLista
          page={page}
          hasMore={hasMore}
          loading={busy}
          onPageChange={(targetPage) => {
            clearSelection();
            loadArenas(targetPage);
          }}
        />
      </section>

      {currentArena && (
        <>
          {/* Dados da arena */}

          <section>
            <h2>Dados da arena</h2>

            <StatusBadge
              status={currentArena.active}
              label={
                currentArena.active
                  ? 'Ativa'
                  : 'Inativa'
              }
            />

            <CampoInput
              label="Nome da arena"
              value={editArenaName}
              maxLength={200}
              disabled={busy}
              onChange={(event) =>
                setEditArenaName(
                  event.target.value
                )
              }
            />

            <button
              type="button"
              className="secondary"
              disabled={busy || !!arenaError}
              onClick={saveArenaName}
            >
              Salvar nome
            </button>

            <button
              type="button"
              className="secondary"
              disabled={busy || !!arenaError}
              onClick={toggleArenaStatus}
            >
              {currentArena.active
                ? 'Inativar arena'
                : 'Ativar arena'}
            </button>
          </section>

          {/* Assinatura atual */}

          <section>
            <h2>Assinatura atual</h2>

            {loadingSubscriptions ? (
              <p>Carregando assinatura...</p>
            ) : subscriptionError ? (
              <>
                <p role="status">
                  {subscriptionError}
                </p>

                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    loadSubscriptions(selected)
                  }
                >
                  Tentar novamente
                </button>
              </>
            ) : currentSubscription ? (
              <>
                <h3>
                  {
                    currentSubscription
                      .version.plan.name
                  }
                </h3>

                <StatusBadge
                  status={currentSubscription.status}
                  label={
                    statusLabel[
                      currentSubscription.status
                    ]
                  }
                />

                <p>
                  Mensalidade:{' '}
                  {formatCurrency(
                    currentSubscription.version.amount
                  )}
                </p>

                <p>
                  Limite de usuários:{' '}
                  {
                    currentSubscription
                      .version.userLimit
                  }
                </p>

                <p>
                  Limite de quadras:{' '}
                  {
                    currentSubscription
                      .version.courtLimit
                  }
                </p>

                {[
                  'ACTIVE',
                  'SUSPENDED',
                  'CANCELED',
                ].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="secondary"
                    disabled={
                      busy ||
                      currentSubscription.status ===
                        value
                    }
                    onClick={() =>
                      changeStatus(
                        currentSubscription.id,
                        value
                      )
                    }
                  >
                    {statusLabel[value]}
                  </button>
                ))}
              </>
            ) : (
              <p>
                Nenhuma assinatura atual cadastrada.
              </p>
            )}
          </section>

          {/* Histórico de assinaturas */}

          <section>
            <h2>Histórico de assinaturas</h2>

            {loadingSubscriptions ? (
              <p>Carregando histórico...</p>
            ) : subscriptionError ? (
              <p>Histórico indisponível.</p>
            ) : subscriptions.filter(
                (item) => item.endedAt
              ).length === 0 ? (
              <p>Nenhuma assinatura histórica.</p>
            ) : (
              <ul>
                {subscriptions
                  .filter((item) => item.endedAt)
                  .map((item) => (
                    <li key={item.id}>
                      <strong>
                        {item.version.plan.name}
                      </strong>

                      {' — '}

                      <StatusBadge
                        status={item.status}
                        label={statusLabel[item.status]}
                      />

                      <p>
                        Mensalidade:{' '}
                        {formatCurrency(
                          item.version.amount
                        )}
                      </p>

                      <p>
                        Encerrada em:{' '}
                        {new Date(
                          item.endedAt
                        ).toLocaleString('pt-BR')}
                      </p>
                    </li>
                  ))}
              </ul>
            )}
          </section>

          {/* Cadastro ou substituição */}

          <button type="button" disabled={busy} onClick={() => setEditingSubscription(true)}>{currentSubscription ? 'Substituir assinatura' : 'Nova assinatura'}</button>
          {editingSubscription && <Modal title={currentSubscription ? 'Substituir assinatura' : 'Nova assinatura'} busy={busy} onClose={() => setEditingSubscription(false)}>
          {message && <p role="status">{message}</p>}
          <form onSubmit={saveSubscription}>
            <h2>
              {currentSubscription
                ? 'Substituir assinatura'
                : 'Nova assinatura'}
            </h2>

            {currentSubscription && (
              <p>
                A assinatura anterior será
                mantida no histórico.
              </p>
            )}

            {loadingPlans && (
              <p>Carregando planos...</p>
            )}

            {planError && (
              <>
                <p role="status">{planError}</p>

                <button
                  type="button"
                  className="secondary"
                  disabled={busy || loadingPlans}
                  onClick={loadPlans}
                >
                  Recarregar planos
                </button>
              </>
            )}

            <CampoSelect
              label="Plano comercial"
              value={version}
              options={versionOptions}
              required
              disabled={
                busy ||
                loadingPlans ||
                !subscriptionsReady
              }
              onChange={(event) =>
                setVersion(event.target.value)
              }
            />

            <CampoSelect
              label="Situação"
              value={status}
              disabled={busy}
              options={Object.entries(
                statusLabel
              ).map(([value, label]) => ({
                value,
                label,
              }))}
              onChange={(event) =>
                setStatus(event.target.value)
              }
            />

            <CampoInput
              label="Vencimento"
              type="date"
              value={dueDate}
              disabled={busy}
              onChange={(event) =>
                setDueDate(event.target.value)
              }
            />

            <button
              type="submit"
              disabled={
                busy ||
                loadingPlans ||
                !subscriptionsReady ||
                !version ||
                !!planError
              }
            >
              {saving
                ? 'Salvando...'
                : currentSubscription
                  ? 'Substituir assinatura'
                  : 'Cadastrar assinatura'}
            </button>
          </form>
          </Modal>}
        </>
      )}

      <p role="status">{message}</p>
    </>
  );
}
