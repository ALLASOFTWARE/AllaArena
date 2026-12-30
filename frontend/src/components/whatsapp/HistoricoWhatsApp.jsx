import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';

import clienteService from '../../services/clienteService.js';
import whatsappService from '../../services/whatsappService.js';
import { clientPath } from '../../routes/paths.js';
import { formatDateOnly, formatDateTime } from '../../utils/financeiro.js';
import {
  historyQuery, messageErrorText, messageKinds, messageStatus, retryReasonError, whatsappError,
} from '../../utils/whatsapp.js';

import CampoInput from '../CampoInput.jsx';
import ClienteSearchSelect from '../ClienteSearchSelect.jsx';
import ListaCadastros, { DetalhesCadastro } from '../cadastros/ListaCadastros.jsx';
import Formulario from './Formulario.jsx';
import useGravacao from './useGravacao.js';

const statusOf = message => messageStatus[message.status] ?? { label: message.status, tone: 'neutral' };
const kindOf = message => messageKinds[message.kind] ?? message.kind;

function Reenviar({ message, csrf, onReload, onClose, onSaved }) {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const state = useGravacao(onReload);

  function submit() {
    const found = retryReasonError(reason);
    setReasonError(found);
    if (found) return 'reason';
    state.run(async () => {
      await whatsappService.retryMessage(message.id, {
        expectedAttemptCount: message.attemptCount, reason: reason.trim(),
      }, csrf);
      onSaved();
    });
    return null;
  }

  return (
    <Formulario title="Reenviar mensagem" action="Colocar na fila" busyLabel="Enviando pedido..." state={state}
      disabled={!message.retryCandidate} onSubmit={submit} onClose={onClose}>
      <p><strong>{kindOf(message)}</strong> para {message.client?.name}. {messageErrorText(message.lastErrorCode)}</p>
      <CampoInput label="Motivo do reenvio" name="reason" required maxLength={300} autoComplete="off" value={reason} error={reasonError} disabled={state.busy}
        onChange={event => { setReason(event.target.value); setReasonError(''); }} />
      <p>A mensagem volta para a fila, sem envio imediato. O servidor confere de novo a conexão, o horário e a autorização do cliente. O pedido fica na auditoria.</p>
    </Formulario>
  );
}

function Detalhes({ message, canRetry, onRetry, onClose }) {
  const status = statusOf(message);
  return (
    <DetalhesCadastro
      title={kindOf(message)}
      onClose={onClose}
      fields={[
        ['Situação', <>{status.label}<small className="whatsapp-help">{status.help}</small></>],
        ['Motivo', messageErrorText(message.lastErrorCode)],
        ['Cliente', message.client?.name],
        ['Telefone', message.recipientPhoneMasked],
        ['Modelo', `${message.templateName} (${message.language})`],
        ['Data do aviso', formatDateOnly(message.occurrenceDate)],
        ['Criada em', formatDateTime(message.createdAt)],
        ['Envio previsto', formatDateTime(message.scheduledAt)],
        ['Tentativas', String(message.attemptCount)],
        ['Próxima tentativa', message.nextAttemptAt && formatDateTime(message.nextAttemptAt)],
        ['Aceita pelo provedor', message.acceptedAt && formatDateTime(message.acceptedAt)],
        ['Entregue', message.deliveredAt && formatDateTime(message.deliveredAt)],
        ['Lida', message.readAt && formatDateTime(message.readAt)],
      ]}
    >
      <Link className="whatsapp-link" to={clientPath(message.clientId)}>Abrir ficha do cliente</Link>
      {canRetry && message.retryCandidate && <button type="button" onClick={onRetry}><RotateCcw size={16} aria-hidden="true" /> Reenviar</button>}
    </DetalhesCadastro>
  );
}

export default function HistoricoWhatsApp({ params, setParams, csrf, canRetry, revision, onFeedback }) {
  const { page, status, kind, clientId } = historyQuery(params);

  const [result, setResult] = useState({ messages: [], hasMore: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [local, setLocal] = useState(0);
  const [client, setClient] = useState(null);
  const [opened, setOpened] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    whatsappService.messages({ page, status, kind, clientId })
      .then(data => { if (active) setResult(data); })
      .catch(failure => {
        if (!active) return;
        setResult({ messages: [], hasMore: false });
        setError(whatsappError(failure));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, status, kind, clientId, revision, local]);

  // O endereço guarda só o identificador; o nome completa o filtro.
  useEffect(() => {
    if (!clientId || client?.id === clientId) return undefined;
    let active = true;
    clienteService.get(clientId)
      .then(data => { if (active) setClient(data.client); })
      .catch(() => { if (active) setClient({ id: clientId, name: 'Cliente não encontrado' }); });
    return () => { active = false; };
  }, [clientId]);

  function change(values) {
    onFeedback(null);
    const next = new URLSearchParams(params);
    // Trocar um filtro volta à primeira página.
    for (const [name, value] of Object.entries({ pagina: '', ...values })) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setParams(next, { replace: true });
  }

  // Em conflito, a lista e a mensagem aberta passam a mostrar a situação atual.
  async function reload() {
    try {
      const data = await whatsappService.messages({ page, status, kind, clientId });
      setResult(data);
      setOpened(previous => {
        const current = data.messages.find(item => item.id === previous?.message.id);
        if (!previous) return previous;
        return { ...previous, message: current ?? { ...previous.message, retryCandidate: false } };
      });
    } catch {
      // A lista continua como estava; o erro do reenvio já aparece na janela.
    }
  }

  function open(message, retry = false) {
    onFeedback(null);
    setOpened({ message, retry });
  }

  const filtered = Boolean(status || kind || clientId);
  const options = labels => Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label.label ?? label}</option>);

  return (
    <>
      <div className="whatsapp-filters">
        <label>Situação
          <select value={status} onChange={event => change({ situacao: event.target.value })}>
            <option value="">Todas</option>
            {options(messageStatus)}
          </select>
        </label>
        <label>Tipo
          <select value={kind} onChange={event => change({ tipo: event.target.value })}>
            <option value="">Todos</option>
            {options(messageKinds)}
          </select>
        </label>
        <ClienteSearchSelect
          label="Cliente" activeOnly={false}
          value={clientId ? (client?.id === clientId ? client : { id: clientId, name: 'Carregando...' }) : null}
          onChange={selected => { setClient(selected); change({ cliente: selected?.id }); }}
        />
      </div>

      <ListaCadastros
        label="Histórico de mensagens"
        items={result.messages}
        loading={loading}
        error={error}
        onRetry={() => setLocal(value => value + 1)}
        emptyTitle={page > 1 ? 'Nenhuma mensagem nesta página' : 'Nenhuma mensagem encontrada'}
        emptyText={filtered ? 'Não há mensagens com estes filtros.' : page > 1 ? 'Volte para a página anterior.' : 'As mensagens criadas pelos avisos automáticos aparecem aqui.'}
        onOpen={message => open(message)}
        describe={message => ({
          title: message.client?.name ?? 'Cliente',
          subtitle: `${kindOf(message)}, ${formatDateTime(message.createdAt)}`,
          badge: statusOf(message),
          action: canRetry && message.retryCandidate
            ? { label: 'Reenviar', icon: RotateCcw, onClick: () => open(message, true) }
            : undefined,
        })}
        page={page}
        hasMore={result.hasMore}
        onPage={value => change({ pagina: value > 1 ? String(value) : '' })}
      />
      {filtered && !loading && !error && (
        <button type="button" className="secondary whatsapp-clear" onClick={() => change({ situacao: '', tipo: '', cliente: '' })}>Limpar filtros</button>
      )}

      {opened && !opened.retry && (
        <Detalhes message={opened.message} canRetry={canRetry} onRetry={() => setOpened({ ...opened, retry: true })} onClose={() => setOpened(null)} />
      )}
      {opened?.retry && (
        <Reenviar
          message={opened.message} csrf={csrf} onReload={reload} onClose={() => setOpened(null)}
          onSaved={() => {
            setOpened(null);
            setLocal(value => value + 1);
            onFeedback({ type: 'success', text: 'Mensagem de volta à fila. Acompanhe a situação aqui.' });
          }}
        />
      )}
    </>
  );
}
