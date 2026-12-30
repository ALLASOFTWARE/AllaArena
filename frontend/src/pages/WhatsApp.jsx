import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';

import whatsappService from '../services/whatsappService.js';
import { whatsappAccess, whatsappError, whatsappTabs } from '../utils/whatsapp.js';

import AcessoNegado from './AcessoNegado.jsx';
import { Abas } from '../components/cadastros/ListaCadastros.jsx';
import ConexaoWhatsApp from '../components/whatsapp/ConexaoWhatsApp.jsx';
import AvisosWhatsApp from '../components/whatsapp/AvisosWhatsApp.jsx';
import ModelosWhatsApp from '../components/whatsapp/ModelosWhatsApp.jsx';
import HistoricoWhatsApp from '../components/whatsapp/HistoricoWhatsApp.jsx';

import './Arena.css';
import '../components/whatsapp/whatsapp.css';

export default function WhatsApp({ user, csrf }) {
  const tabs = whatsappTabs(user);
  return tabs.length ? <Conteudo tabs={tabs} user={user} csrf={csrf} /> : <AcessoNegado />;
}

function Conteudo({ tabs, user, csrf }) {
  // Aba e filtros ficam no endereço: atualizar a página ou voltar mantém a consulta.
  const [params, setParams] = useSearchParams();
  const tab = tabs.find(item => item.value === params.get('aba'))?.value ?? tabs[0].value;
  const access = whatsappAccess(user);

  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const loaded = useRef(false);

  // Os formulários abertos continuam na tela enquanto os dados são atualizados.
  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [{ settings }, { templates }] = await Promise.all([
        whatsappService.settings(), whatsappService.templates(),
      ]);
      setData({ settings, templates });
      loaded.current = true;
      setError('');
    } catch (failure) {
      // Com dados na tela, a falha vira aviso: nada do que está sendo editado se perde.
      const text = whatsappError(failure);
      setError(text);
      if (loaded.current) setFeedback({ type: 'error', text });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  function changeTab(value) {
    setFeedback(null);
    setParams({ aba: value }, { replace: true });
  }

  function refresh() {
    setFeedback(null);
    if (tab === 'historico') setRevision(value => value + 1);
    else reload();
  }

  const shared = {
    ...data,
    csrf,
    canManage: access.manage,
    onReload: reload,
    onSettings: settings => setData(previous => ({ ...previous, settings })),
    onTemplate: template => setData(previous => ({
      ...previous,
      templates: previous.templates.map(item => (item.kind === template.kind ? template : item)),
    })),
    onFeedback: setFeedback,
    onTab: changeTab,
  };

  return (
    <div className="record-page whatsapp-page">
      <div className="bill-toolbar">
        <Abas label="WhatsApp" tabs={tabs} value={tab} onChange={changeTab} />
        <div className="bill-toolbar-actions">
          <button type="button" className="secondary bill-icon-button" aria-label="Atualizar" disabled={loading} onClick={refresh}>
            <RefreshCw size={17} />
          </button>
        </div>
      </div>

      {feedback && (
        <p className={`financial-feedback ${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.text}</p>
      )}

      {tab === 'historico' ? (
        <HistoricoWhatsApp
          params={params} setParams={setParams} csrf={csrf} canRetry={access.retry}
          revision={revision} onFeedback={setFeedback}
        />
      ) : !data && error ? (
        <section className="bill-card">
          <div className="financial-empty">
            <strong>As configurações não carregaram</strong>
            <p role="alert">{error}</p>
            <button type="button" className="secondary" disabled={loading} onClick={reload}>Tentar de novo</button>
          </div>
        </section>
      ) : !data ? (
        <section className="bill-card"><p className="financial-empty" role="status">Carregando...</p></section>
      ) : (
        <>
          {tab === 'conexao' && <ConexaoWhatsApp {...shared} />}
          {tab === 'avisos' && <AvisosWhatsApp {...shared} />}
          {tab === 'modelos' && <ModelosWhatsApp {...shared} />}
        </>
      )}
    </div>
  );
}
