import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Pencil, Plus, RefreshCw, Wallet } from 'lucide-react';

import { arenaPaths } from '../routes/paths.js';
import { hasPermission } from '../utils/permissoes.js';
import { whatsappAccess } from '../utils/whatsapp.js';
import {
  chargeCategoryLabel, formatCurrency, formatDateOnly, financialError, moneyToDecimal,
} from '../utils/financeiro.js';
import { formatCpf, formatPhone } from '../utils/clientes.js';

import clienteService from '../services/clienteService.js';
import cobrancaService from '../services/cobrancaService.js';

import CampoInput from '../components/CampoInput.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import FormCliente from '../components/clientes/FormCliente.jsx';
import CadastroCobranca from '../components/financeiro/CadastroCobranca.jsx';
import CancelarCobranca from '../components/financeiro/CancelarCobranca.jsx';
import DetalhesCobranca from '../components/financeiro/DetalhesCobranca.jsx';
import HistoricoRecebimentos from '../components/financeiro/HistoricoRecebimentos.jsx';
import ReceberCobranca, { readPendingPayment } from '../components/financeiro/ReceberCobranca.jsx';
import ModalFinanceiro from '../components/financeiro/ModalFinanceiro.jsx';
import PreferenciaWhatsApp from '../components/whatsapp/PreferenciaWhatsApp.jsx';
import ListaContas, { BarraSelecao, FiltroSituacao } from '../components/financeiro/ListaContas.jsx';

import '../components/financeiro/financeiro.css';
import './Clientes.css';
import './FichaCliente.css';

const statusOptions = [
  { value: 'OPEN', label: 'Em aberto', countKey: 'openCount' },
  { value: 'OVERDUE', label: 'Vencidas', countKey: 'overdueCount' },
  { value: 'PARTIAL', label: 'Parciais', countKey: 'partialCount' },
  { value: 'PAID', label: 'Quitadas', countKey: 'paidCount' },
  { value: 'CANCELED', label: 'Canceladas', countKey: 'canceledCount' },
  { value: 'ALL', label: 'Todas', countKey: 'totalCount' },
];

function moneyCents(value) {
  const [whole, fraction] = moneyToDecimal(String(value)).split('.');
  return BigInt(whole) * 100n + BigInt(fraction);
}

function positiveBalance(value) {
  try { return moneyCents(value) > 0n; }
  catch { return false; }
}

function belongsToClient(charge, clientId) {
  return (charge?.clientId || charge?.client?.id) === clientId;
}

function isReceivable(charge, clientId) {
  return belongsToClient(charge, clientId) &&
    charge.status === 'ACTIVE' &&
    charge.financialStatus !== 'PAID' &&
    positiveBalance(charge.outstandingAmount);
}

function sumSelected(items) {
  const total = items.reduce((sum, item) => sum + moneyCents(item.outstandingAmount), 0n);
  return `${total / 100n}.${String(total % 100n).padStart(2, '0')}`;
}

// O total vem primeiro; fiado e mensalidades explicam de onde ele vem.
function ResumoCliente({ client, summary, loading, error, onEditLimit, canWrite, disabled }) {
  const money = value => (loading || error ? '—' : formatCurrency(value));
  const overdue = !loading && !error && positiveBalance(summary?.overdueAmount);

  return (
    <div className="bill-summary client-summary" role="region" aria-label="Resumo financeiro" aria-busy={loading}>
      <div>
        <span>Total a receber</span>
        <strong>{money(summary?.outstandingAmount)}</strong>
        {overdue && <span className="client-overdue"><AlertCircle size={15} aria-hidden="true" /> {formatCurrency(summary.overdueAmount)} já venceram</span>}
      </div>
      <dl>
        <div><dt>Fiado</dt><dd>{money(summary?.nonMonthlyOutstandingAmount)}</dd></div>
        <div><dt>Mensalidades</dt><dd>{money(summary?.monthlyOutstandingAmount)}</dd></div>
        <div>
          <dt>Limite de fiado</dt>
          <dd>
            {client.creditLimit == null ? 'Sem limite' : formatCurrency(client.creditLimit)}
            {canWrite && (
              <button type="button" className="client-limit-edit" aria-label="Editar limite de fiado" disabled={disabled} onClick={onEditLimit}>
                <Pencil size={15} />
              </button>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export default function FichaCliente({ clientId, user, csrf }) {
  const canWrite = hasPermission(user, 'clients.write');
  const whatsapp = whatsappAccess(user);
  const canReadCharges = hasPermission(user, 'charges.read');
  const canCreate = canReadCharges && hasPermission(user, 'charges.create');
  const canCancel = canReadCharges && hasPermission(user, 'charges.cancel');
  const canReadPayments = hasPermission(user, 'payments.read');
  const canReceive = canReadCharges && hasPermission(user, 'payments.receive');
  const canReadCash = hasPermission(user, 'cash.read') || hasPermission(user, 'cash.read.all');

  const [client, setClient] = useState(null);
  const [clientLoading, setClientLoading] = useState(true);
  const [clientError, setClientError] = useState('');
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(canReadCharges);
  const [summaryError, setSummaryError] = useState('');
  const [charges, setCharges] = useState([]);
  const [loading, setLoading] = useState(canReadCharges);
  const [chargesError, setChargesError] = useState('');
  const [status, setStatus] = useState('OPEN');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [tab, setTab] = useState(canReadCharges ? 'charges' : 'payments');
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState([]);
  const [details, setDetails] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [receiveTarget, setReceiveTarget] = useState(null);
  const [lastPayment, setLastPayment] = useState(null);
  const [paymentCharges, setPaymentCharges] = useState([]);
  const [pending, setPending] = useState(() => Boolean(readPendingPayment(user)));
  const [editing, setEditing] = useState(false);
  const [limitEditing, setLimitEditing] = useState(false);
  const [limit, setLimit] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const savingRef = useRef(false);
  const syncingRef = useRef(false);
  const [message, setMessage] = useState(null);
  const [modalError, setModalError] = useState('');

  const blocked = saving || syncing || Boolean(receiveTarget) || clientLoading || Boolean(clientError);

  // A ficha é consultada pelo identificador da rota; o backend valida a arena.
  useEffect(() => {
    let active = true;
    setClientLoading(true);
    setClientError('');

    clienteService.get(clientId)
      .then(result => {
        if (!active) return;
        if (!result?.client || result.client.id !== clientId) {
          throw new Error('Cliente não encontrado.');
        }
        setClient(result.client);
      })
      .catch(error => {
        if (!active) return;
        setClient(null);
        setClientError(financialError(error, 'Não foi possível consultar este cliente.'));
      })
      .finally(() => {
        if (active) setClientLoading(false);
      });

    return () => { active = false; };
  }, [clientId, user.arena.id, user.id, revision]);

  // Os totais são consultados para o cliente inteiro, sem filtro de situação ou página.
  useEffect(() => {
    if (!canReadCharges || !client || client.id !== clientId) return;

    let active = true;
    setSummaryLoading(true);
    setSummaryError('');

    cobrancaService.summary({ clientId })
      .then(result => {
        if (!active) return;
        if (!result?.summary || typeof result.summary !== 'object') {
          throw new Error('Resumo inválido.');
        }
        setSummary(result.summary);
      })
      .catch(error => {
        if (!active) return;
        setSummary(null);
        setSummaryError(financialError(error, 'Não foi possível consultar o resumo financeiro.'));
      })
      .finally(() => {
        if (active) setSummaryLoading(false);
      });

    return () => { active = false; };
  }, [canReadCharges, client?.id, clientId, user.arena.id, revision]);

  // Listagem paginada, restrita ao cliente.
  useEffect(() => {
    if (!canReadCharges || !client || client.id !== clientId) return;

    let active = true;
    setLoading(true);
    setChargesError('');

    cobrancaService.list({ clientId, status, page })
      .then(result => {
        if (!active) return;

        // Defesa adicional da interface; o isolamento real está no backend.
        if (!Array.isArray(result?.charges) ||
            result.charges.some(charge => !belongsToClient(charge, clientId))) {
          throw new Error('Resposta de cobranças inválida.');
        }

        setCharges(result.charges);
        setHasMore(Boolean(result.hasMore));
        setSelected(previous => previous.map(item =>
          result.charges.find(charge => charge.id === item.id) || item
        ).filter(item => isReceivable(item, clientId)));
      })
      .catch(error => {
        if (!active) return;
        setCharges([]);
        setHasMore(false);
        setChargesError(financialError(error, 'Não foi possível consultar as cobranças.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [canReadCharges, client?.id, clientId, user.arena.id, status, page, revision]);

  function refresh() {
    setSelected([]);
    setPending(Boolean(readPendingPayment(user)));
    setRevision(value => value + 1);
  }

  function checkPending() {
    const exists = Boolean(readPendingPayment(user));
    setPending(exists);
    if (exists) {
      setMessage({ type: 'error', text: 'Confirme o recebimento pendente antes de iniciar outro.' });
    }
    return exists;
  }

  function openClientReceipt() {
    if (!canReceive || !canReadCash || blocked || summaryLoading || summaryError ||
        !positiveBalance(summary?.outstandingAmount) || checkPending()) return;

    setMessage(null);
    setReceiveTarget({ all: true });
  }

  async function openSelectedReceipt(items) {
    if (!canReceive || !canReadCash || blocked || syncingRef.current || !items.length || checkPending()) return;

    syncingRef.current = true;
    setSyncing(true);
    setMessage(null);
    try {
      const results = await Promise.all(items.map(item => cobrancaService.get(item.id)));
      const current = results.map(result => result.charge);

      if (current.some(item => !isReceivable(item, clientId))) {
        setMessage({ type: 'error', text: 'Algumas cobranças mudaram de situação. Confira os saldos e tente novamente.' });
        refresh();
        return;
      }
      if (checkPending()) return;
      setReceiveTarget({ charges: current });
    } catch (error) {
      setMessage({ type: 'error', text: financialError(error, 'Não foi possível atualizar as cobranças selecionadas.') });
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }

  function selectCharge(charge, checked) {
    if (blocked || pending || !canReceive || !canReadCash) return;
    if (checked && !isReceivable(charge, clientId)) return;

    setSelected(items => checked
      ? items.some(item => item.id === charge.id) ? items : [...items, charge]
      : items.filter(item => item.id !== charge.id));
  }

  function closeReceipt() {
    setReceiveTarget(null);
    setPending(Boolean(readPendingPayment(user)));
  }

  function receiptResult(payment, success) {
    setPending(Boolean(readPendingPayment(user)));
    if (!success) return;

    setLastPayment(payment);
    setPaymentCharges(receiveTarget?.charges || []);
    setReceiveTarget(null);
    setSelected([]);
    setRevision(value => value + 1);
    setMessage({ type: 'success', text: 'Pagamento confirmado.' });
  }

  async function mutate(operation, text, inline = false) {
    if (savingRef.current || !client || clientError) return false;

    savingRef.current = true;
    setSaving(true);
    setModalError('');
    try {
      await operation();
      setShowCreate(false);
      setCancelTarget(null);
      setLimitEditing(false);
      setEditing(false);
      setMessage({ type: 'success', text });
      setSelected([]);
      setPage(1);
      setRevision(value => value + 1);
      return true;
    } catch (error) {
      const text = financialError(error, 'Não foi possível concluir a operação. Confira os dados.');
      setModalError(text);
      // A mudança de situação não abre janela: o erro aparece na própria ficha.
      if (inline) setMessage({ type: 'error', text });
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function createCharge(data) {
    if (!canCreate || !client?.active || data.clientId !== clientId) return false;
    return mutate(() => cobrancaService.create(data, csrf), 'Cobrança registrada na ficha do cliente.');
  }

  function cancelCharge(id, data) {
    if (!canCancel || id !== cancelTarget?.id || !belongsToClient(cancelTarget, clientId)) return false;
    return mutate(() => cobrancaService.cancel(id, data, csrf), 'Cobrança cancelada.');
  }

  function startEdit() {
    if (!canWrite || blocked) return;
    setModalError('');
    setEditing(true);
  }

  function saveClient(data) {
    if (!canWrite) return false;
    return mutate(async () => {
      try {
        await clienteService.update(clientId, data, csrf);
      } catch (error) {
        if (error.detail === 'Dados inválidos') error.detail = 'Confira os dados. O CPF e a data de nascimento precisam ser válidos.';
        throw error;
      }
    }, 'Cadastro atualizado.');
  }

  function toggleActive() {
    if (!canWrite || blocked) return;
    mutate(() => clienteService.changeStatus(clientId, !client.active, csrf),
      client.active ? 'Cliente inativado.' : 'Cliente ativado.', true);
  }

  function startLimitEdit() {
    if (!canWrite || blocked) return;
    setModalError('');
    setLimit(client.creditLimit == null ? '' : String(client.creditLimit).replace('.', ','));
    setLimitEditing(true);
  }

  async function saveLimit(event) {
    event.preventDefault();
    if (!canWrite) return;
    let creditLimit = null;
    try {
      if (limit.trim()) creditLimit = moneyToDecimal(limit);
    } catch (error) {
      setModalError(error.message);
      return;
    }
    await mutate(() => clienteService.update(clientId, { creditLimit }, csrf), 'Limite de fiado atualizado.');
  }

  const hasFinancialAccess = canReadCharges || canReadPayments;
  const canPaySelected = canReceive && canReadCash && !pending;
  const canPayAll = canPaySelected && !summaryLoading && !summaryError && positiveBalance(summary?.outstandingAmount);
  const canCancelCharge = charge => canCancel &&
    charge.status === 'ACTIVE' &&
    charge.paidAmount === '0.00' &&
    charge.originKind === 'MANUAL';
  const canAct = charge => canPaySelected && isReceivable(charge, clientId);
  const effectiveTab = tab === 'charges' && !canReadCharges ? 'payments' : tab;

  return (
    <div className="client-profile financial-page">
      <div className="client-profile-top">
        <Link className="client-back" to={arenaPaths.clients}>
          <ArrowLeft size={18} aria-hidden="true" /> Todos os clientes
        </Link>
        <div>
          {client && canWrite && (
            <button type="button" className="secondary" disabled={blocked} onClick={startEdit}>
              <Pencil size={16} aria-hidden="true" /> Editar
            </button>
          )}
          <button
            type="button"
            className="secondary bill-icon-button"
            disabled={clientLoading || saving || syncing || Boolean(receiveTarget)}
            onClick={refresh}
            aria-label="Atualizar ficha"
          >
            <RefreshCw size={17} />
          </button>
        </div>
      </div>

      {!client ? (
        <div className="client-profile-panel">
          {clientLoading ? 'Carregando ficha...' : (
            <p role="alert">{clientError || 'Cliente não encontrado.'}</p>
          )}
        </div>
      ) : (
        <>
          <div className="client-profile-panel client-profile-header">
            <div>
              <div className="client-profile-name">
                <h2>{client.name}</h2>
                {!client.active && <StatusBadge status={false} />}
              </div>
              <p>{formatPhone(client.phone) || 'Telefone não informado'}</p>
            </div>
            <div className="client-profile-actions">
              {canCreate && client.active && (
                <button type="button" className="secondary" disabled={blocked} onClick={() => { setModalError(''); setShowCreate(true); }}>
                  <Plus size={18} /> Nova cobrança
                </button>
              )}
              {canReceive && (
                <button type="button" disabled={blocked || !canPayAll} onClick={openClientReceipt}>
                  <Wallet size={18} /> Receber pagamento
                </button>
              )}
            </div>
            <details className="client-personal-data">
              <summary>Dados cadastrais</summary>
              <dl>
                <div><dt>Telefone</dt><dd>{formatPhone(client.phone) || '—'}</dd></div>
                <div><dt>CPF</dt><dd>{formatCpf(client.cpf) || '—'}</dd></div>
                <div><dt>Nascimento</dt><dd>{formatDateOnly(client.birthDate)}</dd></div>
                <div><dt>Limite de fiado</dt><dd>{client.creditLimit == null ? 'Sem limite' : formatCurrency(client.creditLimit)}</dd></div>
                {client.notes && <div className="client-notes"><dt>Observações</dt><dd>{client.notes}</dd></div>}
              </dl>
              {canWrite && (
                <div className="financial-actions">
                  {!canReadCharges && <button type="button" className="secondary" disabled={blocked} onClick={startLimitEdit}><Pencil size={16} aria-hidden="true" /> Editar limite de fiado</button>}
                  <button type="button" className="secondary" disabled={blocked} onClick={toggleActive}>{client.active ? 'Inativar cliente' : 'Ativar cliente'}</button>
                </div>
              )}
            </details>
          </div>

          {whatsapp.preference && (
            <PreferenciaWhatsApp client={client} csrf={csrf} canEdit={whatsapp.editPreference} refreshKey={revision} />
          )}

          {message && <div className={`financial-feedback ${message.type}`} role="status">{message.text}</div>}

          {pending && canReceive && !receiveTarget && (
            <div className="client-pending" role="alert">
              <AlertCircle size={19} aria-hidden="true" />
              <div>
                <strong>Recebimento pendente de confirmação</strong>
                <p>Resolva a operação existente antes de receber novamente.</p>
                <Link to={arenaPaths.receivables}>Conferir em Contas a receber</Link>
              </div>
            </div>
          )}

          {canReadCharges && (
            <>
              <ResumoCliente
                client={client}
                summary={summary}
                loading={summaryLoading}
                error={summaryError}
                onEditLimit={startLimitEdit}
                canWrite={canWrite}
                disabled={blocked}
              />
              {summaryError && <p className="client-inline-error" role="alert">{summaryError} Use Atualizar para tentar novamente.</p>}
              {canReceive && !canReadCash && <p className="client-inline-error">Para receber, é necessária a permissão de consulta do caixa.</p>}
            </>
          )}

          {hasFinancialAccess && (
            <>
              <div className="receivables-tabs" role="tablist" aria-label="Histórico do cliente">
                {canReadCharges && (
                  <button type="button" role="tab" aria-selected={effectiveTab === 'charges'} className={effectiveTab === 'charges' ? 'active' : ''} onClick={() => setTab('charges')}>
                    Cobranças
                  </button>
                )}
                {(canReadPayments || lastPayment) && (
                  <button type="button" role="tab" aria-selected={effectiveTab === 'payments'} className={effectiveTab === 'payments' ? 'active' : ''} onClick={() => setTab('payments')}>
                    Recebimentos
                  </button>
                )}
              </div>

              {effectiveTab === 'charges' && canReadCharges && (
                <>
                  <FiltroSituacao
                    options={statusOptions.map(({ countKey, ...option }) => ({ ...option, count: summary?.[countKey] }))}
                    value={status}
                    onChange={value => { setStatus(value); setPage(1); }}
                  />
                  {chargesError && <p className="client-inline-error" role="alert">{chargesError}</p>}
                  <ListaContas
                    label="Cobranças do cliente"
                    items={charges}
                    loading={loading}
                    error={Boolean(chargesError)}
                    emptyTitle={status === 'OPEN' ? 'Nada em aberto' : 'Nenhuma cobrança nesta situação'}
                    emptyText={status === 'OPEN' ? 'Este cliente não tem cobranças a pagar.' : 'Troque a situação para ver as demais.'}
                    describe={charge => ({ title: charge.description, subtitle: chargeCategoryLabel[charge.category] })}
                    settledLabel="recebido"
                    actionLabel="Receber"
                    canAct={canAct}
                    onAction={charge => openSelectedReceipt([charge])}
                    onDetails={setDetails}
                    selectedIds={selected.map(item => item.id)}
                    onSelect={canPaySelected ? selectCharge : undefined}
                    disabled={blocked || loading}
                    page={page}
                    hasMore={hasMore}
                    onPage={setPage}
                  />
                  {selected.length > 0 && canPaySelected && (
                    <BarraSelecao count={selected.length} singular="cobrança selecionada" plural="cobranças selecionadas" total={sumSelected(selected)}>
                      <button type="button" className="secondary" disabled={blocked} onClick={() => setSelected([])}>Limpar</button>
                      <button type="button" disabled={blocked || loading} onClick={() => openSelectedReceipt(selected)}><Wallet size={17} aria-hidden="true" /> {syncing ? 'Atualizando...' : 'Receber'}</button>
                    </BarraSelecao>
                  )}
                </>
              )}

              {effectiveTab === 'payments' && (canReadPayments || lastPayment) && (
                <HistoricoRecebimentos
                  payment={lastPayment}
                  charges={paymentCharges}
                  canRead={canReadPayments}
                  clientId={clientId}
                  refreshKey={revision}
          user={user}
          csrf={csrf}
          canReverse={hasPermission(user, 'payments.reverse')}
          canReadCash={canReadCash}
          onReversed={() => {
            setLastPayment(null);
            setPaymentCharges([]);
            setSelected([]);
            setRevision(value => value + 1);
            setMessage({ type: 'success', text: 'Estorno confirmado.' });
          }}
        />
              )}
            </>
          )}

          {!hasFinancialAccess && (
            <p className="client-profile-panel">Você não possui permissão para consultar os dados financeiros deste cliente.</p>
          )}

          {showCreate && canCreate && client.active && (
            <ModalFinanceiro label="Nova cobrança" locked={saving} onClose={() => setShowCreate(false)}>
              {modalError && <div className="financial-feedback error" role="alert">{modalError}</div>}
              <CadastroCobranca fixedClient={client} busy={saving} onSave={createCharge} onCancel={() => setShowCreate(false)} />
            </ModalFinanceiro>
          )}

          {cancelTarget && canCancel && (
            <ModalFinanceiro label="Cancelar cobrança" locked={saving} onClose={() => setCancelTarget(null)}>
              {modalError && <div className="financial-feedback error" role="alert">{modalError}</div>}
              <CancelarCobranca charge={cancelTarget} busy={saving} onConfirm={cancelCharge} onCancel={() => setCancelTarget(null)} />
            </ModalFinanceiro>
          )}

          {details && (
            <ModalFinanceiro label="Detalhes da cobrança" onClose={() => setDetails(null)}>
              <DetalhesCobranca
                charge={details}
                onClose={() => setDetails(null)}
                onCancel={canCancelCharge(details) && !blocked ? () => { setModalError(''); setCancelTarget(details); setDetails(null); } : undefined}
                onReceive={canAct(details) && !blocked ? () => { setDetails(null); openSelectedReceipt([details]); } : undefined}
              />
            </ModalFinanceiro>
          )}

          {receiveTarget && canReceive && (
            <ModalFinanceiro label="Registrar pagamento" locked onClose={() => {}}>
              <ReceberCobranca
                user={user}
                csrf={csrf}
                canReadCash={canReadCash}
                client={receiveTarget.all ? client : null}
                summary={receiveTarget.all ? summary : null}
                charges={receiveTarget.charges || []}
                onClose={closeReceipt}
                onResult={receiptResult}
              />
            </ModalFinanceiro>
          )}

          {editing && canWrite && (
            <FormCliente client={client} busy={saving} error={modalError} onSave={saveClient} onClose={() => setEditing(false)} />
          )}

          {limitEditing && canWrite && (
            <ModalFinanceiro label="Editar limite de fiado" locked={saving} onClose={() => setLimitEditing(false)}>
              <form className="client-limit-form" onSubmit={saveLimit}>
                <CampoInput
                  label="Limite de fiado (R$)"
                  value={limit}
                  onChange={event => setLimit(event.target.value)}
                  inputMode="decimal"
                  placeholder="Sem limite"
                  disabled={saving}
                />
                <p className="client-limit-help">Deixe em branco para não definir um limite.</p>
                {modalError && <p className="campo-erro" role="alert">{modalError}</p>}
                <div className="financial-actions">
                  <button type="button" className="secondary" disabled={saving} onClick={() => setLimitEditing(false)}>Cancelar</button>
                  <button type="submit" disabled={saving}>{saving ? 'Salvando...' : 'Salvar limite'}</button>
                </div>
              </form>
            </ModalFinanceiro>
          )}
        </>
      )}
    </div>
  );
}
