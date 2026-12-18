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
  Pencil,
  Lock,
  Eye,
  RefreshCw,
  MoreHorizontal,
  ArrowDownCircle,
  ArrowUpCircle,
  X,
} from 'lucide-react';

import caixaService from '../services/caixaService.js';

import CampoInput from '../components/CampoInput.jsx';
import CampoSelect from '../components/CampoSelect.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';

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

        setRegisters(result.registers);
        setRegisterHasMore(result.hasMore);
      })
      .catch(error => {
        if (!active) return;

        setRegisters([]);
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
        setSessionHasMore(result.hasMore);
      })
      .catch(error => {
        if (!active) return;

        setSessions([]);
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
    setTab('sessions');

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

  if (!canRead) {
    return <p>Você não possui acesso aos caixas.</p>;
  }

  return (
    <div className="cash-page">
      {canManage && tab === 'registers' && <button type="button" className="cash-mobile-new" disabled={saving} onClick={() => setForm({ kind: 'register' })}><Plus size={18}/> Novo caixa</button>}
      {/* Barra de navegação */}

      <div className="cash-toolbar">
        <div className="cash-tabs">
          <button
            type="button"
            className={
              tab === 'registers'
                ? 'cash-tab active'
                : 'cash-tab'
            }
            disabled={saving}
            onClick={() => {
              closeDetails();
              setTab('registers');
            }}
          >
            <Wallet size={18} />
            Caixas cadastrados
          </button>

          <button
            type="button"
            className={
              tab === 'sessions'
                ? 'cash-tab active'
                : 'cash-tab'
            }
            disabled={saving}
            onClick={() => {
              closeDetails();
              setTab('sessions');
            }}
          >
            <Eye size={18} />
            Sessões de caixa
          </button>
        </div>

        <button
          type="button"
          className="secondary cash-toolbar-refresh"
          disabled={saving || Boolean(form)}
          onClick={refresh}
        >
          <RefreshCw size={17} />
          Atualizar
        </button>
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

      {/* Caixas cadastrados */}

      {tab === 'registers' && (
        <section>
          <div className="cash-section-header cash-register-heading">
            <h2>Caixas cadastrados</h2>

            {canManage && (
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  setForm({ kind: 'register' })
                }
              >
                <Plus size={18} />
                Novo caixa
              </button>
            )}
          </div>

          <form
            className="cash-search"
            onSubmit={event => {
              event.preventDefault();

              setRegisterPage(1);
              setAppliedSearch(search.trim());
            }}
          >
            <CampoInput
              label="Buscar caixa"
              placeholder="Nome do caixa"
              value={search}
              onChange={event =>
                setSearch(event.target.value)
              }
              maxLength={120}
            />

            <button
              type="submit"
              disabled={loadingRegisters}
            >
              Buscar
            </button>
            <button type="button" className="secondary cash-search-refresh" aria-label="Atualizar caixas" disabled={saving || Boolean(form) || loadingRegisters} onClick={refresh}><RefreshCw size={18}/></button>
          </form>

          {loadingRegisters ? (
            <p>Carregando caixas...</p>
          ) : registers.length === 0 ? (
            <p className="cash-empty">
              Nenhum caixa encontrado.
            </p>
          ) : (
            <div className="cash-register-grid">
              {registers.map(register => (
                <div
                  className="cash-register-card"
                  key={register.id}
                >
                  <div className="cash-section-header">
                    <Wallet size={24} />

                    <StatusBadge
                      status={register.active}
                      label={
                        !register.active
                          ? 'Inativo'
                          : register.occupied
                            ? 'Aberto'
                            : 'Disponível'
                      }
                    />
                  </div>

                  <h3>{register.name}</h3>

                  <div className="cash-form-actions">
                    {register.active &&
                      !register.occupied &&
                      canOpen && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            setForm({
                              kind: 'open',
                              register,
                            })
                          }
                        >
                          Abrir caixa
                        </button>
                      )}

                    {register.openSession && (
                      <button
                        type="button"
                        className="secondary"
                        disabled={saving}
                        onClick={() =>
                          selectSession(
                            register.openSession.id
                          )
                        }
                      >
                        <Eye size={16} />
                        Consultar
                      </button>
                    )}

                    {canManage && (
                      <>
                        <div className="cash-desktop-actions">
                        <button
                          type="button"
                          className="secondary"
                          disabled={saving}
                          onClick={() =>
                            setForm({
                              kind: 'register',
                              register,
                            })
                          }
                        >
                          <Pencil size={16} />
                          Editar
                        </button>

                        <button
                          type="button"
                          className="secondary"
                          disabled={
                            saving ||
                            register.occupied
                          }
                          onClick={() =>
                            changeRegisterStatus(register)
                          }
                        >
                          {register.active
                            ? 'Inativar'
                            : 'Reativar'}
                        </button>
                        </div>
                        <details className="cash-mobile-menu"><summary aria-label={`Ações para ${register.name}`}><MoreHorizontal size={20}/></summary><div>
                          <button type="button" disabled={saving} onClick={event => { event.currentTarget.closest('details').open = false; setForm({ kind: 'register', register }); }}>Editar</button>
                          <button type="button" disabled={saving || register.occupied} onClick={event => { event.currentTarget.closest('details').open = false; changeRegisterStatus(register); }}>{register.active ? 'Inativar' : 'Reativar'}</button>
                        </div></details>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <PaginacaoLista
            page={registerPage}
            hasMore={registerHasMore}
            loading={loadingRegisters}
            onPageChange={setRegisterPage}
          />
        </section>
      )}

      {/* Sessões de caixa */}

      {tab === 'sessions' && (
        <section>
          <div className="cash-section-header">
            <h2>Histórico de sessões</h2>
          </div>

          <CampoSelect
            label="Situação"
            placeholder=""
            value={sessionStatus}
            onChange={event => {
              setSessionStatus(event.target.value);
              setSessionPage(1);
            }}
            options={[
              { value: 'ALL', label: 'Todas' },
              { value: 'OPEN', label: 'Abertas' },
              { value: 'CLOSED', label: 'Fechadas' },
            ]}
          />

          {loadingSessions ? (
            <p>Carregando sessões...</p>
          ) : sessions.length === 0 ? (
            <p className="cash-empty">
              Nenhuma sessão encontrada.
            </p>
          ) : (
            <div className="cash-table-wrapper">
              <table className="cash-table">
                <thead>
                  <tr>
                    <th>Caixa</th>
                    <th>Operador</th>
                    <th>Abertura</th>
                    <th>Fundo de abertura</th>
                    <th>Situação</th>
                    <th>Ações</th>
                  </tr>
                </thead>

                <tbody>
                  {sessions.map(item => (
                    <tr key={item.id}>
                      <td data-label="Caixa">
                        {item.cashRegister.name}
                      </td>

                      <td data-label="Operador">{item.operator.name}</td>

                      <td data-label="Abertura">
                        {formatDateTime(item.openedAt)}
                      </td>

                      <td data-label="Fundo de abertura">
                        {formatCurrency(item.openingAmount)}
                      </td>

                      <td data-label="Situação">
                        <StatusBadge
                          status={!item.closedAt}
                          label={
                            item.closedAt
                              ? 'Fechado'
                              : 'Aberto'
                          }
                        />
                      </td>

                      <td data-label="Ações">
                        <button
                          type="button"
                          className="secondary"
                          disabled={saving}
                          onClick={() =>
                            selectSession(item.id)
                          }
                        >
                          <Eye size={16} />
                          Detalhes
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <PaginacaoLista
            page={sessionPage}
            hasMore={sessionHasMore}
            loading={loadingSessions}
            onPageChange={setSessionPage}
          />
        </section>
      )}

      {/* Detalhes da sessão selecionada */}

      {selectedId && (
        <>
          <div className="cash-toolbar">
            <h2>Detalhes do caixa</h2>

            <button
              type="button"
              className="secondary"
              disabled={saving}
              onClick={closeDetails}
            >
              <X size={16} />
              Fechar detalhes
            </button>
          </div>

          {loadingDetail ? (
            <section>
              Carregando informações do caixa...
            </section>
          ) : summary && (
            <>
              <ResumoCaixa summary={summary} />

              {openSession && (
                <div className="cash-operation-actions">
                  {ownSession && canSupply && (
                    <button
                      type="button"
                      className="secondary"
                      disabled={saving}
                      onClick={() =>
                        setForm({
                          kind: 'movement',
                          type: 'SUPPLY',
                        })
                      }
                    >
                      <ArrowDownCircle size={18} />
                      Suprimento
                    </button>
                  )}

                  {ownSession && canWithdraw && (
                    <button
                      type="button"
                      className="secondary"
                      disabled={saving}
                      onClick={() =>
                        setForm({
                          kind: 'movement',
                          type: 'WITHDRAWAL',
                        })
                      }
                    >
                      <ArrowUpCircle size={18} />
                      Sangria
                    </button>
                  )}

                  {canClose &&
                    (ownSession || canCloseOther) && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          setForm({ kind: 'close' })
                        }
                      >
                        <Lock size={18} />
                        Fechar caixa
                      </button>
                    )}
                </div>
              )}

              {openSession &&
                ownSession &&
                form?.kind === 'movement' &&
                (
                  form.type === 'SUPPLY'
                    ? canSupply
                    : canWithdraw
                ) && (
                  <Modal title={form.type === "SUPPLY" ? "Suprimento" : "Sangria"} busy={saving} onClose={() => setForm(null)}>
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

              {openSession &&
                form?.kind === 'close' &&
                canClose &&
                (ownSession || canCloseOther) && (
                  <Modal title={"Fechamento de caixa"} busy={saving} onClose={() => setForm(null)}>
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