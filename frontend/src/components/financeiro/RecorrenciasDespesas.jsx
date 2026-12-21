import React, { useEffect, useRef, useState } from 'react';

import {
  Plus,
  RefreshCw,
  Pencil,
  Pause,
  Play,
} from 'lucide-react';

import Modal from '../Modal.jsx';
import PaginacaoLista from '../PaginacaoLista.jsx';
import CadastroRecorrencia from './CadastroRecorrencia.jsx';

import contaPagarService from '../../services/contaPagarService.js';

import { hasPermission } from '../../utils/permissoes.js';

import {
  formatCurrency,
  formatDateOnly,
  financialError,
  moneyToDecimal,
} from '../../utils/financeiro.js';

const frequencyLabels = {
  WEEKLY: 'Semanal',
  MONTHLY: 'Mensal',
  YEARLY: 'Anual',
};

function pendingKey(user) {
  return `alla-expense-recurrence:${user.arena.id}:${user.id}`;
}

function readPending(user) {
  try {
    const operation = JSON.parse(
      sessionStorage.getItem(pendingKey(user))
    );

    if (
      operation?.data?.operationKey &&
      (
        operation.kind === 'create' ||
        (operation.kind === 'confirm' && operation.id)
      )
    ) {
      return operation;
    }
  } catch {
    // Nenhuma operação recuperável.
  }

  return null;
}

function useList(loader, key, page, status, revision) {
  const [state, setState] = useState({
    items: [],
    loading: true,
    hasMore: false,
    error: '',
  });

  useEffect(() => {
    let active = true;

    setState({
      items: [],
      loading: true,
      hasMore: false,
      error: '',
    });

    loader({ page, status })
      .then(result => {
        if (!active) return;

        setState({
          items: result[key],
          loading: false,
          hasMore: result.hasMore,
          error: '',
        });
      })
      .catch(error => {
        if (!active) return;

        setState({
          items: [],
          loading: false,
          hasMore: false,
          error: financialError(
            error,
            'Não foi possível carregar os registros.'
          ),
        });
      });

    return () => {
      active = false;
    };
  }, [loader, key, page, status, revision]);

  return state;
}

export default function RecorrenciasDespesas({
  user,
  csrf,
  onChanged,
}) {
  const canManage = hasPermission(
    user,
    'expenses.recurring.manage'
  );

  const [revision, setRevision] = useState(0);
  const [rulePage, setRulePage] = useState(1);
  const [occurrencePage, setOccurrencePage] = useState(1);
  const [status, setStatus] = useState('ALL');

  const [modal, setModal] = useState(null);
  const [selected, setSelected] = useState(null);
  const [amount, setAmount] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [pending, setPending] = useState(
    () => readPending(user)
  );

  const submitting = useRef(false);

  const rules = useList(
    contaPagarService.listRules,
    'rules',
    rulePage,
    status,
    revision
  );

  const occurrences = useList(
    contaPagarService.listOccurrences,
    'occurrences',
    occurrencePage,
    'PENDING',
    revision
  );

  function refresh() {
    setRevision(value => value + 1);
    onChanged?.();
  }

  function open(type, item = null) {
    if (!canManage || busy || pending) return;

    setSelected(item);
    setAmount('');
    setError('');
    setFeedback('');
    setModal(type);
  }

  function close() {
    if (submitting.current) return;

    setModal(null);
    setSelected(null);
    setError('');
  }

  async function execute(action, operation = null) {
    if (!canManage || submitting.current) return;

    submitting.current = true;
    setBusy(true);
    setError('');
    setFeedback('');

    try {
      if (operation) {
        sessionStorage.setItem(
          pendingKey(user),
          JSON.stringify(operation)
        );

        setPending(operation);
      }

      try {
        await action();
      } catch (error) {
        const definitive =
          error.status >= 400 &&
          error.status < 500 &&
          ![401, 403, 408, 429].includes(error.status);

        if (operation) {
          if (definitive) {
            sessionStorage.removeItem(pendingKey(user));
            setPending(null);
          } else {
            setModal(null);
          }
        }

        setError(financialError(
          error,
          operation && !definitive
            ? 'Resultado não confirmado. Retome a mesma operação.'
            : 'Não foi possível concluir a operação.'
        ));

        refresh();
        return;
      }

      if (operation) {
        sessionStorage.removeItem(pendingKey(user));
        setPending(null);
      }

      setModal(null);
      setSelected(null);

      setFeedback('Operação realizada com sucesso.');

      setRulePage(1);
      setOccurrencePage(1);

      refresh();
    } catch {
      setError(
        'Não foi possível salvar ou limpar a operação pendente. Confira os registros antes de tentar novamente.'
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function sendOperation(operation) {
    return execute(
      () => operation.kind === 'create'
        ? contaPagarService.createRule(operation.data, csrf)
        : contaPagarService.confirmOccurrence(
            operation.id,
            operation.data,
            csrf
          ),
      operation
    );
  }

  function saveRule(data) {
    if (pending) return;

    if (modal === 'edit') {
      return execute(() =>
        contaPagarService.updateRule(
          selected.id,
          {
            ...data,
            expectedUpdatedAt: selected.updatedAt,
          },
          csrf
        )
      );
    }

    return sendOperation({
      kind: 'create',
      data: {
        ...data,
        operationKey: crypto.randomUUID(),
      },
    });
  }

  function confirmOccurrence(event) {
    event.preventDefault();

    if (pending || submitting.current) return;

    try {
      const value = moneyToDecimal(amount, {
        allowZero: false,
      });

      return sendOperation({
        kind: 'confirm',
        id: selected.id,
        data: {
          amount: value,
          operationKey: crypto.randomUUID(),
        },
      });
    } catch (error) {
      setError(error.message);
    }
  }

  function changeStatus() {
    if (pending) return;

    return execute(() =>
      contaPagarService.setRuleStatus(
        selected.id,
        {
          active: !selected.active,
          expectedUpdatedAt: selected.updatedAt,
        },
        csrf
      )
    );
  }

  const blocked = busy || Boolean(pending);

  return (
    <div className="recurring-page">
      <div className="recurring-toolbar">

        <button
          type="button"
          className="secondary"
          onClick={refresh}
          disabled={busy}
        >
          <RefreshCw size={17} />
          Atualizar
        </button>

        {canManage && (
          <button
            type="button"
            disabled={blocked}
            onClick={() => open('create')}
          >
            <Plus size={17} />
            Nova recorrência
          </button>
        )}
      </div>

      {feedback && (
        <p className="financial-feedback" role="status">
          {feedback}
        </p>
      )}

      {error && !modal && (
        <p className="campo-erro" role="alert">
          {error}
        </p>
      )}

      {pending && (
        <div className="receivables-selection">
          <strong>
            Existe uma operação aguardando confirmação.
          </strong>

          {canManage && (
            <button
              type="button"
              disabled={busy}
              onClick={() => sendOperation(pending)}
            >
              {busy ? 'Confirmando...' : 'Retomar operação'}
            </button>
          )}
        </div>
      )}

      <section className="recurring-section">
        <h2>Despesas aguardando valor</h2>

        {occurrences.loading && <p>Carregando...</p>}

        {occurrences.error && (
          <p className="campo-erro">
            {occurrences.error}
          </p>
        )}

        {!occurrences.loading &&
          !occurrences.error &&
          !occurrences.items.length && (
            <p className="recurring-empty">
              Nenhuma despesa aguardando valor.
            </p>
          )}

        <div className="recurring-grid">
          {occurrences.items.map(item => (
            <article
              className="recurring-card recurring-pending"
              key={item.id}
            >
              <h3>{item.description}</h3>

              <small>{item.category?.name}</small>

              <dl>
                <div>
                  <dt>Competência</dt>
                  <dd>{formatDateOnly(item.competenceDate)}</dd>
                </div>

                <div>
                  <dt>Vencimento</dt>
                  <dd>{formatDateOnly(item.scheduledDue)}</dd>
                </div>
              </dl>

              {canManage && (
                <button
                  type="button"
                  disabled={blocked}
                  onClick={() => open('confirm', item)}
                >
                  Informar valor
                </button>
              )}
            </article>
          ))}
        </div>

        {(occurrences.items.length > 0 ||
          occurrencePage > 1) && (
          <PaginacaoLista
            page={occurrencePage}
            hasMore={occurrences.hasMore}
            loading={occurrences.loading}
            onPageChange={setOccurrencePage}
          />
        )}
      </section>

      <section className="recurring-section">
        <div className="recurring-section-header">
          <h2>Despesas recorrentes</h2>

          <select
            aria-label="Situação da recorrência"
            value={status}
            onChange={event => {
              setStatus(event.target.value);
              setRulePage(1);
            }}
          >
            <option value="ALL">Todas</option>
            <option value="ACTIVE">Ativas</option>
            <option value="INACTIVE">Inativas</option>
          </select>
        </div>

        <p className="recurring-note">
          Geração automática com até 7 dias de antecedência.
          As despesas variáveis precisam ter o valor confirmado.
        </p>

        {rules.loading && <p>Carregando...</p>}

        {rules.error && (
          <p className="campo-erro">
            {rules.error}
          </p>
        )}

        {!rules.loading &&
          !rules.error &&
          !rules.items.length && (
            <p className="recurring-empty">
              Nenhuma recorrência encontrada.
            </p>
          )}

        <div className="recurring-grid">
          {rules.items.map(rule => (
            <article className="recurring-card" key={rule.id}>
              <div className="recurring-card-header">
                <div>
                  <h3>{rule.description}</h3>
                  <small>{rule.category?.name}</small>
                </div>

                <span
                  className={`recurring-status ${
                    rule.active ? 'active' : 'inactive'
                  }`}
                >
                  {rule.active ? 'Ativa' : 'Inativa'}
                </span>
              </div>

              <div className="recurring-value">
                {rule.mode === 'FIXED'
                  ? formatCurrency(rule.fixedAmount)
                  : 'Valor variável'}
              </div>

              <dl>
                <div>
                  <dt>Periodicidade</dt>
                  <dd>{frequencyLabels[rule.frequency]}</dd>
                </div>

                <div>
                  <dt>Primeiro vencimento</dt>
                  <dd>{formatDateOnly(rule.firstDueDate)}</dd>
                </div>

                <div>
                  <dt>Data final</dt>
                  <dd>
                    {rule.endDate
                      ? formatDateOnly(rule.endDate)
                      : 'Sem prazo final'}
                  </dd>
                </div>
              </dl>

              {canManage && (
                <div className="financial-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={blocked}
                    onClick={() => open('edit', rule)}
                  >
                    <Pencil size={16} />
                    Editar
                  </button>

                  <button
                    type="button"
                    className="secondary"
                    disabled={blocked}
                    onClick={() => open('status', rule)}
                  >
                    {rule.active
                      ? <Pause size={16} />
                      : <Play size={16} />}

                    {rule.active ? 'Inativar' : 'Reativar'}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>

        {(rules.items.length > 0 || rulePage > 1) && (
          <PaginacaoLista
            page={rulePage}
            hasMore={rules.hasMore}
            loading={rules.loading}
            onPageChange={setRulePage}
          />
        )}
      </section>

      {(modal === 'create' || modal === 'edit') && (
        <CadastroRecorrencia
          key={selected?.id || 'new'}
          rule={modal === 'edit' ? selected : null}
          busy={busy}
          error={error}
          onSave={saveRule}
          onClose={close}
        />
      )}

      {modal === 'confirm' && selected && (
        <Modal
          title="Confirmar despesa variável"
          onClose={close}
          busy={busy}
        >
          <form
            className="expense-modal-form"
            onSubmit={confirmOccurrence}
          >
            <h3>{selected.description}</h3>

            <p>
              Vencimento: {formatDateOnly(selected.scheduledDue)}
            </p>

            <label>
              Valor da despesa (R$)

              <input
                value={amount}
                onChange={event => setAmount(event.target.value)}
                inputMode="decimal"
                placeholder="0,00"
                required
                disabled={busy}
              />
            </label>

            <p className="recurring-note">
              A confirmação gera uma conta a pagar,
              sem movimentar o caixa.
            </p>

            {error && (
              <p className="campo-erro" role="alert">
                {error}
              </p>
            )}

            <div className="financial-actions">
              <button
                type="button"
                className="secondary"
                onClick={close}
                disabled={busy}
              >
                Voltar
              </button>

              <button type="submit" disabled={blocked}>
                {busy ? 'Confirmando...' : 'Confirmar despesa'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {modal === 'status' && selected && (
        <Modal
          title={
            selected.active
              ? 'Inativar recorrência'
              : 'Reativar recorrência'
          }
          onClose={close}
          busy={busy}
        >
          <h3>{selected.description}</h3>

          <p>
            {selected.active
              ? 'As despesas já geradas serão preservadas. Nenhuma nova despesa será gerada durante o período de inatividade.'
              : 'A geração será retomada sem criar despesas referentes ao período inativo.'}
          </p>

          {error && (
            <p className="campo-erro" role="alert">
              {error}
            </p>
          )}

          <div className="financial-actions">
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={close}
            >
              Voltar
            </button>

            <button
              type="button"
              disabled={blocked}
              onClick={changeStatus}
            >
              {busy
                ? 'Salvando...'
                : selected.active
                  ? 'Confirmar inativação'
                  : 'Confirmar reativação'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}