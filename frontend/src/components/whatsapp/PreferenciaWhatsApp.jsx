import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';

import whatsappService from '../../services/whatsappService.js';
import { clientMessagesPath } from '../../routes/paths.js';
import { formatDateTime } from '../../utils/financeiro.js';
import { formatWhatsAppPhone, preferenceActions, preferenceSummary, whatsappError } from '../../utils/whatsapp.js';

import CampoInput from '../CampoInput.jsx';
import Modal from '../Modal.jsx';
import Formulario from './Formulario.jsx';
import useGravacao from './useGravacao.js';

import './whatsapp.css';

// Registro feito pelo atendente: a origem é sempre escrita e a autorização é confirmada à mão.
const records = {
  GRANT: {
    title: 'Registrar autorização',
    label: 'Como o cliente autorizou',
    placeholder: 'Ex.: pediu no balcão, em conversa com a Ana',
    confirm: phone => `O cliente autorizou receber avisos no número ${phone}`,
    note: 'Vale para mensalidades, fiado, reservas e pagamentos. Os avisos só começam depois que você ligar.',
    success: 'Autorização registrada. Os avisos continuam desligados até você ligar.',
  },
  REVOKE: {
    title: 'Retirar autorização',
    label: 'Como o cliente pediu',
    placeholder: 'Ex.: pediu por telefone',
    note: 'O cliente deixa de receber qualquer mensagem, inclusive de aniversário.',
    success: 'Autorização retirada.',
  },
  BIRTHDAY_GRANT: {
    title: 'Autorizar aniversário',
    label: 'Como o cliente autorizou',
    placeholder: 'Ex.: marcou a opção na ficha de cadastro',
    confirm: phone => `O cliente autorizou receber mensagem de aniversário no número ${phone}`,
    note: 'Esta autorização é separada da geral e vale só para a mensagem de aniversário.',
    success: 'Autorização de aniversário registrada.',
  },
  BIRTHDAY_REVOKE: {
    title: 'Retirar aniversário',
    label: 'Como o cliente pediu',
    placeholder: 'Ex.: pediu no balcão',
    note: 'Os outros avisos continuam como estão.',
    success: 'Autorização de aniversário retirada.',
  },
};

function Registro({ action, preference, onReload, onSave, onClose }) {
  const record = records[action];
  const state = useGravacao(onReload);
  const [source, setSource] = useState('');
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const phone = preference.phone;

  // Se o telefone mudar durante o registro, a confirmação precisa ser refeita.
  useEffect(() => { setConfirmed(false); }, [phone]);

  function submit() {
    if (!source.trim()) {
      setError('Conte como foi o pedido.');
      return 'source';
    }
    state.run(() => onSave({
      action, consentSource: source.trim(), ...(record.confirm ? { consentPhone: phone } : {}),
    }, record.success));
    return null;
  }

  return (
    <Formulario title={record.title} action={record.title} secondary="Voltar" state={state} saved={preferenceSummary(preference).label}
      disabled={Boolean(record.confirm) && (!confirmed || !phone)} onSubmit={submit} onClose={onClose}>
      <CampoInput label={record.label} name="source" required maxLength={200} autoComplete="off" placeholder={record.placeholder}
        value={source} error={error} disabled={state.busy}
        onChange={event => { setSource(event.target.value); setError(''); }} />
      {record.confirm && (
        <label className="whatsapp-check">
          <input type="checkbox" checked={confirmed} disabled={state.busy || !phone} onChange={event => setConfirmed(event.target.checked)} />
          <span>{record.confirm(formatWhatsAppPhone(phone))}</span>
        </label>
      )}
      <p>{record.note}</p>
    </Formulario>
  );
}

function Consentimento({ title, status, date, source, phone, children }) {
  return (
    <section className="whatsapp-consent">
      <h3>{title}</h3>
      <strong>{status}</strong>
      {date && <p>{[formatDateTime(date), phone, source].filter(Boolean).join(', ')}</p>}
      <div>{children}</div>
    </section>
  );
}

const consentText = { GRANTED: 'Autorizado', REVOKED: 'Autorização retirada', NOT_RECORDED: 'Sem autorização registrada' };

function Gerenciar({ client, preference, canEdit, feedback, onReload, onRecord, onSave, onClose }) {
  const state = useGravacao(onReload);
  const can = canEdit ? preferenceActions(preference, client.active) : {};

  function toggle(action) {
    state.run(() => onSave({ action }, action === 'ENABLE' ? 'Avisos ligados para este cliente.' : 'Avisos desligados para este cliente.'));
  }

  return (
    <Modal title="Avisos por WhatsApp" size="small" busy={state.busy} onClose={onClose}>
      <div className="whatsapp-preference">
        {feedback && <p className="financial-feedback success" role="status">{feedback}</p>}
        {state.error && <p className="financial-feedback error" role="alert">{state.error}</p>}
        {!client.active && <p className="whatsapp-note">O cliente está inativo e não recebe avisos.</p>}
        {!preference.phone && <p className="whatsapp-note">O cadastro não tem um telefone brasileiro válido com DDD. Corrija o telefone para registrar a autorização.</p>}
        {preference.needsReconsent && preference.phone && <p className="record-pending">O telefone do cadastro mudou. A autorização anterior não vale para o número novo.</p>}

        <Consentimento
          title="Autorização geral" status={consentText[preference.consentStatus]}
          date={preference.consentRecordedAt} source={preference.consentSource}
          phone={preference.consentPhone && formatWhatsAppPhone(preference.consentPhone)}
        >
          {can.grant && <button type="button" disabled={state.busy} onClick={() => onRecord('GRANT')}>Registrar autorização</button>}
          {can.revoke && <button type="button" className="secondary" disabled={state.busy} onClick={() => onRecord('REVOKE')}>Retirar autorização</button>}
        </Consentimento>

        <Consentimento title="Avisos deste cliente" status={preference.enabled ? 'Ligados' : 'Desligados'}>
          {can.enable && <button type="button" disabled={state.busy} onClick={() => toggle('ENABLE')}>{state.busy ? 'Ligando...' : 'Ligar avisos'}</button>}
          {can.disable && <button type="button" className="secondary" disabled={state.busy} onClick={() => toggle('DISABLE')}>{state.busy ? 'Desligando...' : 'Desligar avisos'}</button>}
        </Consentimento>

        <Consentimento
          title="Mensagem de aniversário" status={consentText[preference.birthdayConsentStatus]}
          date={preference.birthdayConsentRecordedAt} source={preference.birthdayConsentSource}
        >
          {preference.birthdayConsentStatus === 'GRANTED' && !preference.birthdayEligible && <p>Só será enviada com os avisos deste cliente ligados.</p>}
          {preference.birthdayConsentStatus === 'GRANTED' && !client.birthDate && <p>Falta a data de nascimento no cadastro.</p>}
          {canEdit && !can.birthdayGrant && !can.birthdayRevoke && <p>Primeiro é preciso ter a autorização geral.</p>}
          {can.birthdayGrant && <button type="button" className="secondary" disabled={state.busy} onClick={() => onRecord('BIRTHDAY_GRANT')}>Autorizar aniversário</button>}
          {can.birthdayRevoke && <button type="button" className="secondary" disabled={state.busy} onClick={() => onRecord('BIRTHDAY_REVOKE')}>Retirar aniversário</button>}
        </Consentimento>

        <p className="whatsapp-note">Registrar a autorização não envia nenhuma mensagem.</p>
        <Link className="whatsapp-link" to={clientMessagesPath(client.id)}>Ver mensagens deste cliente</Link>
      </div>
    </Modal>
  );
}

// Uma linha na ficha; autorização, avisos e aniversário ficam na janela.
export default function PreferenciaWhatsApp({ client, csrf, canEdit, refreshKey }) {
  const [preference, setPreference] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [open, setOpen] = useState(false);
  const [record, setRecord] = useState(null);
  const [feedback, setFeedback] = useState('');

  async function reload() {
    try {
      setPreference((await whatsappService.preference(client.id)).preference);
    } catch {
      // Mantém o que está na tela; o erro da gravação já está à vista.
    }
  }

  // A ficha atualiza o cadastro na mesma revisão; trocar o telefone cancela a autorização.
  useEffect(() => {
    let active = true;
    setError('');
    whatsappService.preference(client.id)
      .then(result => { if (active) setPreference(result.preference); })
      .catch(failure => {
        if (!active) return;
        setPreference(null);
        setError(whatsappError(failure));
      });
    return () => { active = false; };
  }, [client, refreshKey, revision]);

  async function save(data, text) {
    setFeedback('');
    const result = await whatsappService.savePreference(client.id, { expectedVersion: preference.version, ...data }, csrf);
    setPreference(result.preference);
    setRecord(null);
    setFeedback(text);
  }

  function close() {
    setOpen(false);
    setFeedback('');
  }

  const summary = preference && preferenceSummary(preference);

  return (
    <div className="client-profile-panel whatsapp-row" role="group" aria-label="WhatsApp">
      <MessageCircle size={20} aria-hidden="true" />
      <div>
        <strong>WhatsApp</strong>
        {error
          ? <span role="alert">{error}</span>
          : <span>{summary ? summary.label : 'Carregando...'}</span>}
      </div>
      {error
        ? <button type="button" className="secondary" onClick={() => setRevision(value => value + 1)}>Tentar de novo</button>
        : preference && <button type="button" className="secondary" aria-label={canEdit ? 'Gerenciar avisos por WhatsApp' : 'Ver avisos por WhatsApp'} onClick={() => setOpen(true)}>{canEdit ? 'Gerenciar' : 'Ver'}</button>}

      {open && preference && !record && (
        <Gerenciar
          client={client} preference={preference} canEdit={canEdit} feedback={feedback} onReload={reload} onSave={save}
          onRecord={action => { setFeedback(''); setRecord(action); }} onClose={close}
        />
      )}
      {open && preference && record && (
        <Registro action={record} preference={preference} onReload={reload} onSave={save} onClose={() => setRecord(null)} />
      )}
    </div>
  );
}
