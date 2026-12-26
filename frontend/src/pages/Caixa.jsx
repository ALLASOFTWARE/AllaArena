import Modal from '../components/Modal.jsx';
import React, {
  useEffect,
  useRef,
  useState,
} from 'react';

import './Caixa.css';

import {
  Plus,
  Wallet,
  Lock,
  RefreshCw,
  MoreHorizontal,
  ArrowDownCircle,
  ArrowLeft,
  ArrowUpCircle,
  ChevronRight,
  X,
} from 'lucide-react';

import caixaService from '../services/caixaService.js';

import StatusBadge from '../components/StatusBadge.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';

import { FiltroSituacao } from '../components/financeiro/ListaContas.jsx';

import CadastroCaixa from '../components/caixa/CadastroCaixa.jsx';
import AberturaCaixa from '../components/caixa/AberturaCaixa.jsx';
import ResumoCaixa from '../components/caixa/ResumoCaixa.jsx';
import MovimentacaoCaixa from '../components/caixa/MovimentacaoCaixa.jsx';
import ExtratoCaixa from '../components/caixa/ExtratoCaixa.jsx';

import FechamentoCaixa, {
  ConferenciaCaixa,
} from '../components/caixa/FechamentoCaixa.jsx';

import {
  hasPermission,
} from '../utils/permissoes.js';

import {
  formatCurrency,
  formatDateTime,
  financialError,
} from '../utils/financeiro.js';

const sessionFilters = [
  { value: 'ALL', label: 'Todos' },
  { value: 'OPEN', label: 'Abertos' },
  { value: 'CLOSED', label: 'Fechados' },
];

export default function Caixa({ user, csrf }) {
  // Permissões

  const canRead =
    hasPermission(user, 'cash.read') ||
    hasPermission(user, 'cash.read.all');

  const canManage = hasPermission(
    user, 'cash.manage'
  );

  const canOpen = hasPermission(
    user, 'cash.open'
  );

  const canClose = hasPermission(
    user, 'cash.close'
  );

  const canCloseOther = hasPermission(
    user, 'cash.close.other'
  );

  const canSupply = hasPermission(
    user, 'cash.supply'
  );

  const canWithdraw = hasPermission(
    user, 'cash.withdraw'
  );

  // Navegação e controle geral

  const [tab, setTab] = useState('registers');

  const [form, setForm] = useState(null);

  const [saving, setSaving] = useState(false);

  const savingRef = useRef(false);

  const [message, setMessage] = useState(null);

  const [revision, setRevision] = useState(0);

  // Caixas cadastrados

  const [registers, setRegisters] = useState([]);

  const [registerPage, setRegisterPage] = useState(1);

  const [registerHasMore, setRegisterHasMore] =
    useState(false);

  const [search, setSearch] = useState('');

  const [appliedSearch, setAppliedSearch] =
    useState('');

  const [loadingRegisters, setLoadingRegisters] =
    useState(true);

  const visitedRef = useRef(false);

  // Sessões de caixa

  const [sessions, setSessions] = useState([]);

  const [sessionPage, setSessionPage] =
    useState(1);

  const [sessionHasMore, setSessionHasMore] =
    useState(false);

  const [sessionStatus, setSessionStatus] =
    useState('ALL');

  const [loadingSessions, setLoadingSessions] =
    useState(true);

  // Falha de consulta não pode parecer lista vazia.
  const [failed, setFailed] = useState({});

  // Sessão selecionada

  const [selectedId, setSelectedId] =
    useState(null);

  const [summary, setSummary] = useState(null);

  const [closing, setClosing] = useState(null);

  const [loadingDetail, setLoadingDetail] =
    useState(false);

  // Extrato

  const [movements, setMovements] = useState([]);

  const [movementPage, setMovementPage] =
    useState(1);

  const [movementHasMore, setMovementHasMore] =
    useState(false);

  const [loadingMovements, setLoadingMovements] =
    useState(false);

  const session = summary?.session;

  const ownSession =
    session?.operatorId === user.id;

  const openSession =
    session && !session.closedAt;

  // Carregar caixas

  useEffect(() => {
    if (!canRead) return;

    let active = true;

    setLoadingRegisters(true);

    caixaService
      .listRegisters(
        registerPage,
        appliedSearch
      )
      .then(result => {
        if (!active) return;

        // Quem já tem caixa aberto entra direto nele, uma vez por visita.
        const own = result.registers.find(
          register => register.openSession?.operatorId === user.id
        );

        if (own && !visitedRef.current) setSelectedId(own.openSession.id);
        visitedRef.current = true;

        setRegisters(result.registers);
        setFailed(previous => ({ ...previous, registers: false }));
        setRegisterHasMore(result.hasMore);
      })
      .catch(error => {
        if (!active) return;

        setRegisters([]);
        setFailed(previous => ({ ...previous, registers: true }));
        setRegisterHasMore(false);

        setMessage({
          type: 'error',
          text: financialError(
            error,
            'Não foi possível consultar os caixas.'
          ),
        });
      })
      .finally(() => {
        if (active) {
          setLoadingRegisters(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    canRead,
    registerPage,
    appliedSearch,
    revision,
    user.arena.id,
    user.id,
  ]);

  // Carregar sessões

  useEffect(() => {
    if (!canRead) return;

    let active = true;

    setLoadingSessions(true);

    caixaService
      .listSessions({
        page: sessionPage,
        status: sessionStatus,
      })
      .then(result => {
        if (!active) return;

        setSessions(result.sessions);
        setFailed(previous => ({ ...previous, sessions: false }));
        setSessionHasMore(result.hasMore);
      })
      .catch(error => {
        if (!active) return;

        setSessions([]);
        setFailed(previous => ({ ...previous, sessions: true }));
        setSessionHasMore(false);

        setMessage({
          type: 'error',
          text: financialError(
            error,
            'Não foi possível consultar as sessões.'
          ),
        });
      })
      .finally(() => {
        if (active) {
          setLoadingSessions(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    canRead,
    sessionPage,
    sessionStatus,
    revision,
    user.arena.id,
  ]);

  // Carregar resumo e fechamento

  useEffect(() => {
    if (!selectedId || !canRead) {
      setSummary(null);
      setClosing(null);
      setLoadingDetail(false);

      return;
    }

    let active = true;

    setLoadingDetail(true);

    async function loadDetails() {
      try {
        const result =
          await caixaService.getSummary(selectedId);

        const closed = result.session.closedAt
          ? await caixaService.getClosing(selectedId)
          : null;

        if (!active) return;

        setSummary(result);
        setClosing(closed);
      } catch (error) {
        if (!active) return;

        setSummary(null);
        setClosing(null);

        setMessage({
          type: 'error',
          text: financialError(
            error,
            'Não foi possível consultar a sessão.'
          ),
        });
      } finally {
        if (active) {
          setLoadingDetail(false);
        }
      }
    }

    loadDetails();

    return () => {
      active = false;
    };
  }, [
    selectedId,
    canRead,
    revision,
  ]);

  // Carregar movimentações

  useEffect(() => {
    if (!selectedId || !canRead) {
      setMovements([]);
      setMovementHasMore(false);
      setLoadingMovements(false);

      return;
    }

    let active = true;

    setLoadingMovements(true);

    caixaService
      .listMovements(selectedId, {
        page: movementPage,
      })
      .then(result => {
        if (!active) return;

        setMovements(result.movements);
        setMovementHasMore(result.hasMore);
      })
      .catch(error => {
        if (!active) return;

        setMovements([]);
        setMovementHasMore(false);

        setMessage({
          type: 'error',
          text: financialError(
            error,
            'Não foi possível carregar o extrato.'
          ),
        });
      })
      .finally(() => {
        if (active) {
          setLoadingMovements(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    selectedId,
    movementPage,
    canRead,
    revision,
  ]);

  // Atualização geral

  function refresh() {
    setRevision(previous => previous + 1);
  }

  // Controle das operações

  async function runMutation(
    operation,
    successMessage,
    onSuccess
  ) {
    if (savingRef.current) return false;

    savingRef.current = true;

    setSaving(true);
    setMessage(null);

    try {
      const result = await operation();

      onSuccess?.(result);

      setForm(null);

      setMessage({
        type: 'success',
        text: successMessage,
      });

      refresh();

      return true;
    } catch (error) {
      setMessage({
        type: 'error',

        text: financialError(
          error,
          'Não foi possível confirmar a operação. Verifique o histórico antes de iniciar outra.'
        ),
      });

      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  // Seleção de sessão

  function selectSession(id) {
    setForm(null);

    if (id === selectedId) {
      refresh();
      return;
    }

    setSelectedId(id);
    setSummary(null);
    setClosing(null);
    setMovements([]);
    setMovementPage(1);
  }

  function closeDetails() {
    setForm(null);
    setMessage(null);
    setSelectedId(null);
    setSummary(null);
    setClosing(null);
  }

  // Cadastro e edição

  function saveRegister(data, id) {
    return runMutation(
      () => id
        ? caixaService.updateRegister(id, data, csrf)
        : caixaService.createRegister(data, csrf),

      id
        ? 'Caixa atualizado com sucesso.'
        : 'Caixa cadastrado com sucesso.'
    );
  }

  function changeRegisterStatus(register) {
    const active = !register.active;

    if (
      !active &&
      !window.confirm(
        `Deseja inativar "${register.name}"?`
      )
    ) {
      return;
    }

    return runMutation(
      () => caixaService.changeRegisterStatus(
        register.id,
        active,
        csrf
      ),

      active
        ? 'Caixa reativado com sucesso.'
        : 'Caixa inativado com sucesso.'
    );
  }

  // Abertura

  function handleOpen(data) {
    return runMutation(
      () => caixaService.openSession(data, csrf),

      'Caixa aberto com sucesso.',

      result => selectSession(
        result.session.id
      )
    );
  }

  // Suprimento e sangria

  function handleMovement(id, data) {
    return runMutation(
      () => caixaService.createMovement(
        id,
        data,
        csrf
      ),

      data.type === 'SUPPLY'
        ? 'Suprimento registrado com sucesso.'
        : 'Sangria registrada com sucesso.',

      () => setMovementPage(1)
    );
  }

  // Fechamento

  function handleClose(id, data) {
    return runMutation(
      () => caixaService.closeSession(
        id,
        data,
        csrf
      ),

      'Caixa fechado com sucesso.',

      () => setSessionStatus('ALL')
    );
  }

  const canMove = openSession && ownSession;

  const canCloseSession = openSession &&
    canClose &&
    (ownSession || canCloseOther);

  // Seu caixa primeiro, depois os abertos, os disponíveis e os inativos.
  const orderedRegisters = registers
    .map(register => ({
      ...register,
      own: register.openSession?.operatorId === user.id,
    }))
    .sort((first, second) =>
      Number(second.own) - Number(first.own) ||
      Number(second.occupied) - Number(first.occupied) ||
      Number(second.active) - Number(first.active)
    );

  // Com poucos caixas a lista já basta; a busca aparece quando ajuda.
  const showSearch = Boolean(appliedSearch) ||
    registerPage > 1 ||
    registerHasMore ||
    registers.length > 6;

  if (!canRead) {
    return <p>Você não possui acesso aos caixas.</p>;
  }

  return (
    <div className="cash-page">
      {/* Navegação */}

      <div className="bill-toolbar">
        {selectedId ? (
          <button
            type="button"
            className="secondary"
            disabled={saving}
            onClick={closeDetails}
          >
            <ArrowLeft size={18} aria-hidden="true" />
            {tab === 'sessions' ? 'Histórico' : 'Todos os caixas'}
          </button>
        ) : (
          <div className="receivables-tabs" role="tablist" aria-label="Caixas">
            {[['registers', 'Caixas'], ['sessions', 'Histórico']].map(([value, label]) => (
              <button
                type="button"
                role="tab"
                key={value}
                aria-selected={tab === value}
                className={tab === value ? 'active' : ''}
                disabled={saving}
                onClick={() => {
                  setMessage(null);
                  setTab(value);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="bill-toolbar-actions cash-toolbar-actions">
          <button
            type="button"
            className="secondary bill-icon-button"
            aria-label="Atualizar"
            disabled={saving || Boolean(form)}
            onClick={refresh}
          >
            <RefreshCw size={17} />
          </button>

          {canManage && !selectedId && tab === 'registers' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => setForm({ kind: 'register' })}
            >
              <Plus size={18} aria-hidden="true" />
              Novo caixa
            </button>
          )}
        </div>
      </div>

      {message && (
        <div
          className={`cash-feedback ${message.type}`}
          role="status"
        >
          <span>{message.text}</span>

          <button
            type="button"
            className="cash-icon-button"
            aria-label="Dispensar mensagem"
            onClick={() => setMessage(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Formulários de cadastro e abertura */}

      {form?.kind === 'register' && canManage && (
        <Modal title={form.register ? "Editar caixa" : "Cadastrar caixa"} busy={saving} onClose={() => setForm(null)}>
{message?.type === "error" && <p role="alert">{message.text}</p>}
<CadastroCaixa
          key={form.register?.id || 'new-register'}
          register={form.register}
          busy={saving}
          onSave={saveRegister}
          onCancel={() => setForm(null)}
        />
</Modal>
      )}

      {form?.kind === 'open' && canOpen && (
        <Modal title={"Abrir caixa"} busy={saving} onClose={() => setForm(null)}>
{message?.type === "error" && <p role="alert">{message.text}</p>}
<AberturaCaixa
          key={form.register.id}
          register={form.register}
          userName={user.name}
          busy={saving}
          onOpen={handleOpen}
          onCancel={() => setForm(null)}
        />
</Modal>
      )}

      {/* Caixas */}

      {!selectedId && tab === 'registers' && (
        <>
          {showSearch && (
            <form
              className="cash-search"
              onSubmit={event => {
                event.preventDefault();

                setRegisterPage(1);
                setAppliedSearch(search.trim());
              }}
            >
              <input
                aria-label="Buscar caixa"
                placeholder="Buscar caixa pelo nome"
                value={search}
                onChange={event => setSearch(event.target.value)}
                maxLength={120}
              />

              <button type="submit" disabled={loadingRegisters}>
                Buscar
              </button>
            </form>
          )}

          {loadingRegisters && !registers.length ? (
            <p role="status">Carregando caixas...</p>
          ) : failed.registers ? (
            <p className="cash-empty">Os caixas não carregaram. Toque em atualizar para tentar de novo.</p>
          ) : registers.length === 0 ? (
            <div className="cash-empty">
              <strong>Nenhum caixa encontrado</strong>
              {canManage && !appliedSearch && (
                <p>Cadastre o primeiro caixa para começar a receber.</p>
              )}
            </div>
          ) : (
            <div className="cash-register-grid" aria-busy={loadingRegisters}>
              {orderedRegisters.map(register => (
                <div
                  className={`cash-register-card${register.occupied ? ' occupied' : ''}${register.active ? '' : ' inactive'}`}
                  key={register.id}
                >
                  <div className="cash-register-heading">
                    <h3>{register.name}</h3>

                    <StatusBadge
                      status={register.occupied ? 'PARTIAL' : register.active}
                      label={
                        !register.active
                          ? 'Inativo'
                          : register.occupied
                            ? 'Aberto'
                            : 'Disponível'
                      }
                    />
                  </div>

                  <p>
                    {register.openSession
                      ? `${register.own ? 'Seu caixa, desde' : 'Aberto desde'} ${formatDateTime(register.openSession.openedAt)}`
                      : register.occupied
                        ? 'Em uso por outra pessoa'
                        : register.active
                          ? 'Pronto para abrir'
                          : 'Reative para usar de novo'}
                  </p>

                  <div className="cash-register-actions">
                    {register.openSession ? (
                      <button
                        type="button"
                        className="cash-card-open"
                        disabled={saving}
                        onClick={() => selectSession(register.openSession.id)}
                      >
                        Ver caixa
                      </button>
                    ) : register.active && !register.occupied && canOpen && (
                      <button
                        type="button"
                        className="secondary cash-card-open"
                        disabled={saving}
                        onClick={() => setForm({ kind: 'open', register })}
                      >
                        <Wallet size={17} aria-hidden="true" />
                        Abrir caixa
                      </button>
                    )}

                    {canManage && (
                      <details className="cash-menu">
                        <summary aria-label={`Mais ações para ${register.name}`}>
                          <MoreHorizontal size={20} />
                        </summary>

                        <div>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={event => {
                              event.currentTarget.closest('details').open = false;
                              setForm({ kind: 'register', register });
                            }}
                          >
                            Editar nome
                          </button>

                          <button
                            type="button"
                            disabled={saving || register.occupied}
                            onClick={event => {
                              event.currentTarget.closest('details').open = false;
                              changeRegisterStatus(register);
                            }}
                          >
                            {register.active ? 'Inativar' : 'Reativar'}
                          </button>
                        </div>
                      </details>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {(registerPage > 1 || registerHasMore) && (
            <PaginacaoLista
              page={registerPage}
              hasMore={registerHasMore}
              loading={loadingRegisters}
              onPageChange={setRegisterPage}
            />
          )}
        </>
      )}

      {/* Histórico: cada linha é uma abertura de caixa */}

      {!selectedId && tab === 'sessions' && (
        <>
          <FiltroSituacao
            options={sessionFilters}
            value={sessionStatus}
            onChange={value => {
              setSessionStatus(value);
              setSessionPage(1);
            }}
          />

          <section className="bill-card" aria-label="Histórico de caixas" aria-busy={loadingSessions}>
            {loadingSessions ? (
              <p className="cash-empty" role="status">Carregando histórico...</p>
            ) : failed.sessions ? (
              <p className="cash-empty">O histórico não carregou. Toque em atualizar para tentar de novo.</p>
            ) : sessions.length === 0 ? (
              <p className="cash-empty">Nenhum caixa encontrado.</p>
            ) : (
              <div>
                <ul className="cash-history">
                  {sessions.map(item => (
                    <li key={item.id}>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => selectSession(item.id)}
                      >
                        <span className="cash-history-name">
                          <strong>{item.cashRegister.name}</strong>
                          <span>{item.operator.name}</span>
                        </span>

                        <span className="cash-history-dates">
                          <span>Abriu {formatDateTime(item.openedAt)}</span>
                          {item.closedAt && <span>Fechou {formatDateTime(item.closedAt)}</span>}
                        </span>

                        <span className="cash-history-amount">
                          <span>Fundo de abertura</span>
                          <strong>{formatCurrency(item.openingAmount)}</strong>
                        </span>

                        <StatusBadge
                          status={item.closedAt ? 'INACTIVE' : 'PARTIAL'}
                          label={item.closedAt ? 'Fechado' : 'Aberto'}
                        />

                        <ChevronRight size={18} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(sessionPage > 1 || sessionHasMore) && (
              <PaginacaoLista
                page={sessionPage}
                hasMore={sessionHasMore}
                loading={loadingSessions}
                onPageChange={setSessionPage}
              />
            )}
          </section>
        </>
      )}

      {/* Caixa selecionado */}

      {selectedId && (
        <>
          {loadingDetail && !summary ? (
            <p role="status">Carregando o caixa...</p>
          ) : summary && (
            <>
              <ResumoCaixa summary={summary} />

              {((canMove && (canSupply || canWithdraw)) || canCloseSession) && (
                <div className="cash-operation-actions">
                  {canMove && canSupply && (
                    <button
                      type="button"
                      className="secondary"
                      disabled={saving}
                      onClick={() => setForm({ kind: 'movement', type: 'SUPPLY' })}
                    >
                      <ArrowDownCircle size={20} aria-hidden="true" />
                      <span>Suprimento<small>Colocar dinheiro</small></span>
                    </button>
                  )}

                  {canMove && canWithdraw && (
                    <button
                      type="button"
                      className="secondary"
                      disabled={saving}
                      onClick={() => setForm({ kind: 'movement', type: 'WITHDRAWAL' })}
                    >
                      <ArrowUpCircle size={20} aria-hidden="true" />
                      <span>Sangria<small>Retirar dinheiro</small></span>
                    </button>
                  )}

                  {canCloseSession && (
                    <button
                      type="button"
                      className="cash-close-action"
                      disabled={saving || loadingDetail}
                      onClick={() => setForm({ kind: 'close' })}
                    >
                      <Lock size={18} aria-hidden="true" />
                      Fechar caixa
                    </button>
                  )}
                </div>
              )}

              {canMove &&
                form?.kind === 'movement' &&
                (
                  form.type === 'SUPPLY'
                    ? canSupply
                    : canWithdraw
                ) && (
                  <Modal title={form.type === "SUPPLY" ? "Suprimento de caixa" : "Sangria de caixa"} busy={saving} onClose={() => setForm(null)}>
{message?.type === "error" && <p role="alert">{message.text}</p>}
<MovimentacaoCaixa
                    key={`${session.id}:${form.type}`}
                    session={session}
                    type={form.type}
                    busy={saving}
                    onMovement={handleMovement}
                    onCancel={() => setForm(null)}
                  />
</Modal>
                )}

              {canCloseSession &&
                form?.kind === 'close' && (
                  <Modal title={"Fechar caixa"} busy={saving} onClose={() => setForm(null)}>
{message?.type === "error" && <p role="alert">{message.text}</p>}
<FechamentoCaixa
                    key={session.id}
                    summary={summary}
                    busy={saving}
                    onCloseSession={handleClose}
                    onCancel={() => setForm(null)}
                  />
</Modal>
                )}

              {closing && (
                <ConferenciaCaixa closing={closing} />
              )}

              <ExtratoCaixa
                movements={movements}
                page={movementPage}
                hasMore={movementHasMore}
                loading={loadingMovements}
                onPageChange={setMovementPage}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}