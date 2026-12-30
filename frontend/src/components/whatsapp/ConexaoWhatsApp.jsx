import React, { useState } from 'react';
import { Check, Minus, TriangleAlert } from 'lucide-react';

import whatsappService from '../../services/whatsappService.js';
import { formatDateTime } from '../../utils/financeiro.js';
import { checkFeedback, connectionFormData, connectionStatus } from '../../utils/whatsapp.js';

import CampoInput from '../CampoInput.jsx';
import LinhaConfiguracao from '../configuracoes/LinhaConfiguracao.jsx';
import Formulario from './Formulario.jsx';
import useGravacao from './useGravacao.js';

function DadosConexao({ settings, csrf, onReload, onClose, onSaved }) {
  const [form, setForm] = useState({ baseUrl: settings.baseUrl ?? '', apiKey: '' });
  const [errors, setErrors] = useState({});
  const state = useGravacao(onReload);

  const field = name => ({
    name, value: form[name], error: errors[name], disabled: state.busy,
    onChange: event => {
      setForm(previous => ({ ...previous, [name]: event.target.value }));
      setErrors(previous => ({ ...previous, [name]: undefined }));
    },
  });

  function submit() {
    const { errors: found, data } = connectionFormData(form, settings);
    setErrors(found);
    const [first] = Object.keys(found);
    if (first) return first;
    state.run(async () => {
      const result = await whatsappService.saveConnection(data, csrf);
      onSaved(result.settings);
    });
    return null;
  }

  return (
    <Formulario title="Dados da conexão" action="Salvar dados" state={state} saved={settings.baseUrl} onSubmit={submit} onClose={onClose}>
      <CampoInput label="Endereço da Evolution API" type="url" inputMode="url" required autoComplete="off" spellCheck={false}
        placeholder="https://" {...field('baseUrl')} />
      <CampoInput label={settings.hasApiKey ? 'Nova chave de acesso (API Key)' : 'Chave de acesso (API Key)'} type="password" required={!settings.hasApiKey}
        maxLength={1024} autoComplete="new-password" {...field('apiKey')} />
      <p>
        {settings.hasApiKey ? 'Deixe a chave em branco para manter a atual. ' : ''}
        A chave fica protegida no servidor e não volta a aparecer na tela.
      </p>
      {settings.hasApiKey && <p>Trocar o endereço ou a chave desliga o envio e pede uma nova verificação.</p>}
    </Formulario>
  );
}

// Ligar e desligar passam pela mesma confirmação, cada uma com a sua consequência.
function ConfirmarEnvio({ turnOn, settings, csrf, onReload, onClose, onSaved }) {
  const state = useGravacao(onReload);

  function submit() {
    state.run(async () => {
      const result = await whatsappService.saveActivation({
        expectedVersion: settings.version, active: turnOn, automationEnabled: turnOn,
      }, csrf);
      onSaved(result.settings);
    });
  }

  return (
    <Formulario
      title={turnOn ? 'Ligar envio automático?' : 'Desligar envio automático?'}
      action={turnOn ? 'Ligar envio' : 'Desligar envio'}
      busyLabel={turnOn ? 'Ligando...' : 'Desligando...'}
      state={state} onSubmit={submit} onClose={onClose}
    >
      {turnOn ? (
        <>
          <p>Os avisos com modelo ativo passam a ser enviados de verdade, só para clientes que autorizaram.</p>
          <p>O servidor só aceita ligar com a Evolution API homologada e a conexão verificada nos últimos 5 minutos.</p>
        </>
      ) : (
        <p>As mensagens que aguardam envio serão canceladas. O que já está em processamento não é interrompido.</p>
      )}
    </Formulario>
  );
}

function Etapa({ tone, title, value, help, children }) {
  const Icon = tone === 'success' ? Check : tone === 'danger' ? TriangleAlert : Minus;
  return (
    <li className={`whatsapp-step whatsapp-step--${tone}`}>
      <span className="whatsapp-step-icon"><Icon size={17} strokeWidth={2.4} aria-hidden="true" /></span>
      <div>
        <h3>{title}</h3>
        <strong>{value}</strong>
        <p>{help}</p>
      </div>
      {children}
    </li>
  );
}

export default function ConexaoWhatsApp({ settings, csrf, canManage, onReload, onSettings, onFeedback }) {
  const [dialog, setDialog] = useState(null);
  const [checking, setChecking] = useState(false);
  const check = useGravacao(onReload);

  const configured = Boolean(settings.baseUrl && settings.hasApiKey);
  const status = connectionStatus[settings.status] ?? { label: settings.status, tone: 'neutral' };
  const sending = settings.active && settings.automationEnabled;
  const switchedOn = settings.active || settings.automationEnabled;

  function open(name) {
    onFeedback(null);
    setDialog(name);
  }

  function saved(next, text) {
    onSettings(next);
    setDialog(null);
    onFeedback({ type: 'success', text });
  }

  async function verify() {
    onFeedback(null);
    setChecking(false);
    await check.run(async () => {
      try {
        const result = await whatsappService.checkConnection(settings.version, csrf);
        onSettings(result.settings);
        onFeedback(checkFeedback(result));
      } catch (failure) {
        // A verificação desliga o envio antes de consultar a Evolution API;
        // mesmo com falha, a tela precisa mostrar como ficou.
        if (failure.status !== 409) await onReload();
        throw failure;
      }
    });
  }

  return (
    <>
      {check.error && <p className="financial-feedback error" role="alert">{check.error}</p>}

      <div className="settings-block" role="group" aria-label="Situação">
        <h2>Situação</h2>
        <ol className="whatsapp-steps">
          <Etapa
            tone={configured ? 'success' : 'neutral'} title="Dados da conexão"
            value={configured ? 'Salvos' : 'Não informados'}
            help={configured ? 'Salvar os dados não confirma que a conexão funciona.' : 'Informe o endereço e a chave da Evolution API.'}
          >
            {canManage && !configured && <button type="button" onClick={() => open('connection')}>Informar dados</button>}
          </Etapa>

          <Etapa
            tone={configured ? status.tone : 'neutral'} title="Conexão verificada" value={configured ? status.label : 'Ainda não verificada'}
            help={settings.lastCheckedAt ? `Última verificação: ${formatDateTime(settings.lastCheckedAt)}` : 'Nenhuma verificação feita com estes dados.'}
          >
            {canManage && configured && (
              <button type="button" className={settings.status === 'CONNECTED' ? 'secondary' : ''} disabled={check.busy}
                onClick={() => (switchedOn ? setChecking(true) : verify())}>
                {check.busy ? 'Verificando...' : settings.lastCheckedAt ? 'Verificar de novo' : 'Verificar conexão'}
              </button>
            )}
          </Etapa>

          <Etapa
            tone={sending ? 'success' : 'neutral'} title="Envio automático"
            value={sending ? 'Ligado' : settings.active ? 'Integração ativa, envio automático desligado' : 'Desligado'}
            help={sending
              ? `Ligado desde ${formatDateTime(settings.automationStartedAt)}.`
              : 'Nenhuma mensagem é enviada aos clientes. Conexão verificada não libera o envio: ele depende da homologação da Evolution API.'}
          >
            {canManage && !sending && settings.status === 'CONNECTED' && (
              <button type="button" className="secondary" disabled={check.busy} onClick={() => open('on')}>Ligar envio</button>
            )}
            {canManage && switchedOn && (
              <button type="button" className="secondary" disabled={check.busy} onClick={() => open('off')}>Desligar envio</button>
            )}
          </Etapa>
        </ol>
      </div>

      <div className="settings-block" role="group" aria-label="Dados da conexão">
        <h2>Dados da conexão</h2>
        <dl>
          <LinhaConfiguracao
            label="Endereço da Evolution API" value={settings.baseUrl ?? 'Não informado'}
            action={canManage && configured && (
              <button type="button" className="secondary" aria-label="Alterar dados da conexão" disabled={check.busy} onClick={() => open('connection')}>Alterar</button>
            )}
          />
          <LinhaConfiguracao label="Chave de acesso" value={settings.hasApiKey ? 'Salva' : 'Não informada'} help={settings.hasApiKey ? 'Por segurança, a chave não é exibida.' : undefined} />
          <LinhaConfiguracao label="Nome da instância" value={settings.instanceName} help="Definido pelo Alla Arena. A instância na Evolution API precisa ter este nome." />
          {settings.providerVersion && <LinhaConfiguracao label="Versão da Evolution API" value={settings.providerVersion} />}
        </dl>
      </div>

      {dialog === 'connection' && (
        <DadosConexao settings={settings} csrf={csrf} onReload={onReload} onClose={() => setDialog(null)}
          onSaved={next => saved(next, next.lastCheckedAt ? 'Dados salvos.' : 'Dados salvos. Agora verifique a conexão.')} />
      )}
      {(dialog === 'on' || dialog === 'off') && (
        <ConfirmarEnvio turnOn={dialog === 'on'} settings={settings} csrf={csrf} onReload={onReload} onClose={() => setDialog(null)}
          onSaved={next => saved(next, dialog === 'on' ? 'Envio automático ligado.' : 'Envio automático desligado.')} />
      )}
      {checking && (
        <Formulario title="Verificar a conexão?" action="Verificar" state={check}
          onSubmit={() => { verify(); }} onClose={() => setChecking(false)}>
          <p>A verificação desliga o envio automático. Se a conexão estiver certa, será preciso ligar de novo.</p>
        </Formulario>
      )}
    </>
  );
}
