import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileSpreadsheet, FileText, RefreshCw } from 'lucide-react';

import agendaService from '../services/agendaService.js';
import relatorioService from '../services/relatorioService.js';
import {
  periodError, periodFromParams, periodLabel, periodPresets, reportTabs,
} from '../utils/relatorios.js';

import AcessoNegado from './AcessoNegado.jsx';
import CampoInput from '../components/CampoInput.jsx';
import { Abas } from '../components/cadastros/ListaCadastros.jsx';
import { FiltroSituacao } from '../components/financeiro/ListaContas.jsx';
import RelatorioFinanceiro from '../components/relatorios/RelatorioFinanceiro.jsx';
import RelatorioVendas from '../components/relatorios/RelatorioVendas.jsx';
import RelatorioQuadras from '../components/relatorios/RelatorioQuadras.jsx';
import RelatorioPessoas from '../components/relatorios/RelatorioPessoas.jsx';

import './Relatorios.css';

const views = {
  financeiro: RelatorioFinanceiro,
  vendas: RelatorioVendas,
  quadras: RelatorioQuadras,
  pessoas: RelatorioPessoas,
};

async function allCourts() {
  const courts = [];
  for (let page = 1; ; page += 1) {
    const result = await agendaService.courts({ page });
    courts.push(...result.courts);
    if (!result.hasMore) return courts;
  }
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const formats = {
  pdf: {
    extension: 'pdf',
    type: 'application/pdf',
    load: () => import('../utils/arquivoPdf.js').then(module => module.buildPdf),
  },
  excel: {
    extension: 'xlsx',
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    load: () => import('../utils/arquivoExcel.js').then(module => module.buildExcel),
  },
};

export default function Relatorios({ user }) {
  const tabs = reportTabs(user);
  return tabs.length ? <Conteudo tabs={tabs} arena={user.arena.name} /> : <AcessoNegado />;
}

function Conteudo({ tabs, arena }) {
  // Aba e filtros ficam no endereço: atualizar a página ou voltar mantém a consulta.
  const [params, setParams] = useSearchParams();
  const tab = tabs.find(item => item.value === params.get('aba')) ?? tabs[0];
  const { preset, from, to } = periodFromParams(params, tab.value);
  const courtId = tab.value === 'quadras' ? params.get('quadra') ?? '' : '';

  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState(null);
  const [draft, setDraft] = useState(null);
  const [exportError, setExportError] = useState('');
  const [courts, setCourts] = useState([]);

  const key = [tab.kind, from, to, courtId, revision].join('|');
  const current = response?.key === key ? response : null;

  useEffect(() => {
    let active = true;
    setExportError('');

    relatorioService.get(tab.kind, { from, to, courtId })
      .then(({ report }) => { if (active) setResponse({ key, report }); })
      .catch(error => {
        if (active) setResponse({ key, error: error.detail || 'Verifique a conexão.' });
      });

    return () => { active = false; };
  }, [key]);

  // Sem a lista, o relatório continua disponível para todas as quadras.
  useEffect(() => {
    if (tab.value !== 'quadras' || courts.length) return undefined;
    let active = true;
    allCourts().then(result => { if (active) setCourts(result); }).catch(() => {});
    return () => { active = false; };
  }, [tab.value]);

  function change(values) {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(values)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setParams(next, { replace: true });
  }

  function selectPreset(value) {
    if (value === 'outro') {
      setDraft({ from, to, error: '' });
      return;
    }
    setDraft(null);
    change({ periodo: value, de: '', ate: '' });
  }

  function applyDates(event) {
    event.preventDefault();
    const error = periodError(draft);
    if (error) {
      setDraft({ ...draft, error });
      return;
    }
    setDraft(null);
    change({ periodo: 'outro', de: draft.from, ate: draft.to });
  }

  // Os arquivos saem do relatório que está na tela, sem nova consulta.
  async function exportar(format) {
    setExportError('');
    try {
      const file = formats[format];
      const [{ reportDocument }, build] = await Promise.all([
        import('../utils/relatorioDocumento.js'), file.load(),
      ]);
      const court = courts.find(item => item.id === courtId)?.name ??
        (courtId && current.report.schedule?.byCourt[0]?.name);
      const bytes = build(reportDocument(tab, current.report, { arena, court }));
      download(new Blob([bytes], { type: file.type }), `relatorio-${tab.value}-${from}-a-${to}.${file.extension}`);
    } catch {
      setExportError('Não foi possível gerar o arquivo. Tente novamente.');
    }
  }

  const Relatorio = views[tab.value];

  return (
    <div className="record-page report-page">
      <div className="bill-toolbar">
        <Abas label="Relatórios" tabs={tabs} value={tab.value}
          onChange={value => {
            setDraft(null);
            change({ aba: value });
          }} />
        <div className="bill-toolbar-actions">
          <button type="button" className="secondary" aria-label="Exportar em PDF" disabled={!current?.report} onClick={() => exportar('pdf')}>
            <FileText size={17} aria-hidden="true" /> PDF
          </button>
          <button type="button" className="secondary" aria-label="Exportar em Excel" disabled={!current?.report} onClick={() => exportar('excel')}>
            <FileSpreadsheet size={17} aria-hidden="true" /> Excel
          </button>
          <button type="button" className="secondary bill-icon-button" aria-label="Atualizar" disabled={!current}
            onClick={() => setRevision(value => value + 1)}>
            <RefreshCw size={17} />
          </button>
        </div>
      </div>

      <div className="report-filters">
        <FiltroSituacao label="Período" options={periodPresets(tab.value)} value={draft ? 'outro' : preset} onChange={selectPreset} />
        {tab.value === 'quadras' && courts.length > 1 && (
          <select aria-label="Quadra" value={courtId} onChange={event => change({ quadra: event.target.value })}>
            <option value="">Todas as quadras</option>
            {courts.map(court => <option key={court.id} value={court.id}>{court.name}</option>)}
          </select>
        )}
      </div>

      {draft && (
        <form className="bill-search-panel report-dates" onSubmit={applyDates}>
          <CampoInput label="Data inicial" type="date" required value={draft.from}
            onChange={event => setDraft({ ...draft, from: event.target.value, error: '' })} />
          <CampoInput label="Data final" type="date" required value={draft.to}
            onChange={event => setDraft({ ...draft, to: event.target.value, error: '' })} />
          <div>
            <button type="submit">Aplicar</button>
            <button type="button" className="secondary" onClick={() => setDraft(null)}>Cancelar</button>
          </div>
          {draft.error && <p role="alert">{draft.error}</p>}
        </form>
      )}

      <p className="report-period">Período: <strong>{periodLabel({ from, to })}</strong></p>

      {exportError && <p className="financial-feedback error" role="alert">{exportError}</p>}

      {/* Os números do período anterior saem da tela, para não serem lidos como os novos. */}
      {!current && <section className="bill-card"><p className="financial-empty" role="status">Carregando relatório...</p></section>}

      {current?.error && (
        <section className="bill-card">
          <div className="financial-empty">
            <strong>O relatório não carregou</strong>
            <p role="alert">{current.error}</p>
            <button type="button" className="secondary" onClick={() => setRevision(value => value + 1)}>Tentar de novo</button>
          </div>
        </section>
      )}

      {current?.report && <Relatorio key={key} report={current.report} />}
    </div>
  );
}
