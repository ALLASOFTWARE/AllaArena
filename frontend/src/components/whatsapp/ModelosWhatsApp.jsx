import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';

import whatsappService from '../../services/whatsappService.js';
import {
  MAX_PARAMETERS, languageOptions, messageKinds, moveItem, parameterLabel, templateFormData, templateState,
} from '../../utils/whatsapp.js';

import CampoInput from '../CampoInput.jsx';
import CampoSelect from '../CampoSelect.jsx';
import ListaCadastros, { DetalhesCadastro } from '../cadastros/ListaCadastros.jsx';
import Formulario from './Formulario.jsx';
import useGravacao from './useGravacao.js';

const marker = index => `{{${index + 1}}}`;
const parametersText = keys => keys.map((key, index) => `${marker(index)} ${parameterLabel[key] ?? key}`).join(', ');

// A posição na lista é o número da variável no modelo aprovado.
function Variaveis({ value, supported, disabled, onChange }) {
  const full = value.length >= MAX_PARAMETERS;
  return (
    <div className="whatsapp-parameters" role="group" aria-label="Variáveis do modelo">
      <strong>Variáveis, na ordem do modelo</strong>
      {value.length === 0 ? <p>Nenhuma. Deixe assim se o texto aprovado não tiver variáveis.</p> : (
        <ol>
          {value.map((key, index) => {
            const label = parameterLabel[key] ?? key;
            return (
              <li key={`${index}-${key}`}>
                <code>{marker(index)}</code>
                <span>{label}</span>
                <button type="button" className="secondary" aria-label={`Subir ${label}, posição ${index + 1}`} disabled={disabled || index === 0} onClick={() => onChange(moveItem(value, index, -1))}><ArrowUp size={16} /></button>
                <button type="button" className="secondary" aria-label={`Descer ${label}, posição ${index + 1}`} disabled={disabled || index === value.length - 1} onClick={() => onChange(moveItem(value, index, 1))}><ArrowDown size={16} /></button>
                <button type="button" className="secondary" aria-label={`Tirar ${label}, posição ${index + 1}`} disabled={disabled} onClick={() => onChange(value.filter((_, position) => position !== index))}><X size={16} /></button>
              </li>
            );
          })}
        </ol>
      )}
      <div className="whatsapp-add">
        {supported.map(key => (
          <button type="button" key={key} className="secondary" disabled={disabled || full} aria-label={`Adicionar ${parameterLabel[key] ?? key}`} onClick={() => onChange([...value, key])}>
            <Plus size={15} aria-hidden="true" /> {parameterLabel[key] ?? key}
          </button>
        ))}
      </div>
      {full && <p>O limite é de {MAX_PARAMETERS} variáveis.</p>}
    </div>
  );
}

function EditarModelo({ template, csrf, onReload, onClose, onSaved }) {
  const [form, setForm] = useState({
    providerName: template.providerName ?? '',
    language: template.language,
    bodyParameters: template.bodyParameters,
    enabled: template.enabled,
  });
  const [errors, setErrors] = useState({});
  const state = useGravacao(onReload);
  const change = values => { setForm(previous => ({ ...previous, ...values })); setErrors({}); };

  function submit() {
    const { errors: found, data } = templateFormData(form, template);
    setErrors(found);
    const [first] = Object.keys(found);
    if (first) return first;
    state.run(async () => onSaved((await whatsappService.saveTemplate(template.kind, data, csrf)).template));
    return null;
  }

  return (
    <Formulario
      title={messageKinds[template.kind] ?? template.kind} size="medium" action="Salvar modelo" state={state}
      saved={[template.providerName, template.language, templateState(template).label.toLowerCase(), parametersText(template.bodyParameters)].filter(Boolean).join('; ')}
      onSubmit={submit} onClose={onClose}
    >
      <p>Copie os dados do modelo já aprovado na Meta. Salvar aqui não cria nem aprova o modelo.</p>
      <CampoInput label="Nome do modelo" name="providerName" required maxLength={120} autoComplete="off" autoCapitalize="none" spellCheck={false}
        placeholder="exemplo_de_nome" value={form.providerName} error={errors.providerName} disabled={state.busy}
        onChange={event => change({ providerName: event.target.value })} />
      <CampoSelect label="Idioma" name="language" placeholder="" options={languageOptions(form.language)} value={form.language} disabled={state.busy}
        onChange={event => change({ language: event.target.value })} />
      <Variaveis value={form.bodyParameters} supported={template.supportedParameters} disabled={state.busy} onChange={bodyParameters => change({ bodyParameters })} />
      <label className="whatsapp-check">
        <input type="checkbox" checked={form.enabled} disabled={state.busy} onChange={event => change({ enabled: event.target.checked })} />
        <span>Usar este modelo nos avisos automáticos</span>
      </label>
      {template.kind === 'BIRTHDAY' && <p>Só vai para clientes com a autorização específica de aniversário, registrada na ficha.</p>}
    </Formulario>
  );
}

export default function ModelosWhatsApp({ templates, csrf, canManage, onReload, onTemplate, onFeedback }) {
  const [kind, setKind] = useState(null);
  const template = templates.find(item => item.kind === kind);
  const close = () => setKind(null);

  return (
    <>
      <p className="whatsapp-note">O sistema confere a aprovação do modelo na Meta antes de cada envio. Aqui ela não aparece, porque este cadastro não a verifica.</p>

      <ListaCadastros
        label="Modelos de mensagens"
        items={templates.map(item => ({ ...item, id: item.kind }))}
        page={1}
        hasMore={false}
        onOpen={item => { onFeedback(null); setKind(item.kind); }}
        describe={item => {
          const state = templateState(item);
          return {
            title: messageKinds[item.kind] ?? item.kind,
            subtitle: item.providerName ? `${item.providerName} (${item.language})` : 'Informe o modelo aprovado na Meta',
            badge: state,
          };
        }}
      />

      {template && (canManage ? (
        <EditarModelo
          key={template.kind} template={template} csrf={csrf} onReload={onReload} onClose={close}
          onSaved={saved => {
            onTemplate(saved);
            close();
            onFeedback({ type: 'success', text: `Modelo “${messageKinds[saved.kind]}” salvo.` });
          }}
        />
      ) : (
        <DetalhesCadastro title={messageKinds[template.kind] ?? template.kind} onClose={close} fields={[
          ['Situação', templateState(template).label],
          ['Nome do modelo', template.providerName ?? 'Não informado'],
          ['Idioma', template.language],
          ['Variáveis', parametersText(template.bodyParameters) || 'Nenhuma'],
        ]} />
      ))}
    </>
  );
}
