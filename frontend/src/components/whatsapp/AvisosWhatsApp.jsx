import React, { useState } from 'react';

import whatsappService from '../../services/whatsappService.js';
import {
  afterText, beforeText, creditText, minuteToTime, reservationText, scheduleFormData, templateState, weekDays, windowText,
} from '../../utils/whatsapp.js';

import CampoInput from '../CampoInput.jsx';
import CampoSelect from '../CampoSelect.jsx';
import Formulario from './Formulario.jsx';
import useGravacao from './useGravacao.js';

const numbers = (from, to, label) =>
  Array.from({ length: to - from + 1 }, (_, index) => ({ value: from + index, label: label(from + index) }));

function Horarios({ settings, csrf, onReload, onClose, onSaved }) {
  const [form, setForm] = useState({
    start: minuteToTime(settings.windowStartMinute),
    end: minuteToTime(settings.windowEndMinute),
    send: minuteToTime(settings.defaultSendMinute),
  });
  const [errors, setErrors] = useState({});
  const state = useGravacao(onReload);

  const field = name => ({
    name, type: 'time', required: true, value: form[name], error: errors[name], disabled: state.busy,
    onChange: event => {
      setForm(previous => ({ ...previous, [name]: event.target.value }));
      setErrors({});
    },
  });

  function submit() {
    const { errors: found, data } = scheduleFormData(form, settings);
    setErrors(found);
    const [first] = Object.keys(found);
    if (first) return first;
    state.run(async () => onSaved((await whatsappService.saveConnection(data, csrf)).settings));
    return null;
  }

  return (
    <Formulario title="Horário de envio" action="Salvar horários" state={state} onSubmit={submit} onClose={onClose}
      saved={`${windowText(settings)}, lembretes às ${minuteToTime(settings.defaultSendMinute)}`}>
      <div className="whatsapp-pair">
        <CampoInput label="Enviar a partir das" {...field('start')} />
        <CampoInput label="Parar às" {...field('end')} />
      </div>
      <CampoInput label="Horário dos lembretes" {...field('send')} />
      <p>Horário de Brasília. Para enviar até o fim do dia, use 00:00 em “Parar às”.</p>
    </Formulario>
  );
}

// Uma janela por política, com as opções que a API aceita.
function Politica({ title, fields, settings, csrf, save, saved, note, onReload, onClose, onSaved }) {
  const [form, setForm] = useState(() => Object.fromEntries(fields.map(({ name }) => [name, settings[name]])));
  const state = useGravacao(onReload);

  function submit() {
    state.run(async () => onSaved((await save({ expectedVersion: settings.version, ...form }, csrf)).settings));
  }

  return (
    <Formulario title={title} action="Salvar" state={state} saved={saved} onSubmit={submit} onClose={onClose}>
      {fields.map(({ name, label, options }) => (
        <CampoSelect key={name} name={name} label={label} options={options} placeholder="" value={form[name]} disabled={state.busy}
          onChange={event => setForm(previous => ({ ...previous, [name]: Number(event.target.value) }))} />
      ))}
      {note && <p>{note}</p>}
    </Formulario>
  );
}

function Aviso({ label, when, template }) {
  const state = templateState(template);
  return (
    <div className="setting-row">
      <div>
        <dt>{label}</dt>
        <dd>{when}</dd>
      </div>
      <span className={`status-badge status-badge--${state.tone}`}><span className="sr-only">Modelo: </span>{state.label}</span>
    </div>
  );
}

export default function AvisosWhatsApp({ settings, templates, csrf, canManage, onReload, onSettings, onFeedback, onTab }) {
  const [dialog, setDialog] = useState(null);
  const template = kind => templates.find(item => item.kind === kind);
  const configured = Boolean(settings.baseUrl && settings.hasApiKey);
  const canEdit = canManage && configured;
  const sending = settings.active && settings.automationEnabled;

  function saved(next) {
    onSettings(next);
    setDialog(null);
    onFeedback({ type: 'success', text: 'Aviso atualizado.' });
  }

  const form = { settings, csrf, onReload, onClose: () => setDialog(null), onSaved: saved };

  function block(title, key, rows) {
    return (
      <div className="settings-block" role="group" aria-label={title}>
        <div className="whatsapp-block-head">
          <h2>{title}</h2>
          {key && canEdit && (
            <button type="button" className="secondary" aria-label={`Alterar ${title.toLowerCase()}`}
              onClick={() => { onFeedback(null); setDialog(key); }}>Alterar</button>
          )}
        </div>
        <dl>{rows}</dl>
      </div>
    );
  }

  return (
    <>
      {!configured ? (
        <div className="record-pending">
          <span>{canManage ? 'Informe os dados da conexão para poder alterar os avisos.' : 'A conexão ainda não foi configurada.'}</span>
          {canManage && <button type="button" className="secondary" onClick={() => onTab('conexao')}>Ir para Conexão</button>}
        </div>
      ) : !sending && (
        <p className="whatsapp-note">O envio automático está desligado. Estas regras valem quando ele for ligado em Conexão.</p>
      )}

      <p className="whatsapp-note">Cada aviso só sai com o modelo ativo. <button type="button" className="whatsapp-link" onClick={() => onTab('modelos')}>Ver modelos</button></p>

      {block('Mensalidades', 'monthly', (
        <>
          <Aviso label="Antes do vencimento" when={beforeText(settings.monthlyBeforeDays)} template={template('MONTHLY_BEFORE_DUE')} />
          <Aviso label="No vencimento" when="No próprio dia" template={template('MONTHLY_DUE')} />
          <Aviso label="Depois do vencimento" when={afterText(settings.monthlyAfterDays)} template={template('MONTHLY_OVERDUE')} />
        </>
      ))}

      {block('Fiado', 'credit', <Aviso label="Lembrete do saldo em aberto" when={creditText(settings.creditWeekDay)} template={template('CREDIT_REMINDER')} />)}

      {block('Reservas', 'reservation', (
        <>
          <Aviso label="Confirmação" when="Ao fazer a reserva" template={template('RESERVATION_CONFIRMATION')} />
          <Aviso label="Lembrete" when={reservationText(settings.reservationReminderDays)} template={template('RESERVATION_REMINDER')} />
        </>
      ))}

      {block('Pagamentos e aniversários', null, (
        <>
          <Aviso label="Confirmação de pagamento" when="Ao registrar o recebimento" template={template('PAYMENT_CONFIRMATION')} />
          <Aviso label="Aniversário" when="No dia, só para quem autorizou esta mensagem" template={template('BIRTHDAY')} />
        </>
      ))}

      {block('Horário de envio', 'schedule', (
        <>
          <div className="setting-row"><div><dt>Período permitido</dt><dd>{windowText(settings)}</dd></div></div>
          <div className="setting-row"><div><dt>Lembretes e aniversários</dt><dd>Às {minuteToTime(settings.defaultSendMinute)}<small>As confirmações saem assim que possível, dentro do período.</small></dd></div></div>
        </>
      ))}

      {dialog === 'monthly' && (
        <Politica
          {...form} title="Lembretes de mensalidade" save={whatsappService.saveMonthlyPolicy}
          saved={`${beforeText(settings.monthlyBeforeDays)} e ${afterText(settings.monthlyAfterDays)}`}
          fields={[
            { name: 'monthlyBeforeDays', label: 'Primeiro lembrete', options: numbers(1, 30, count => `${beforeText(count)} do vencimento`) },
            { name: 'monthlyAfterDays', label: 'Lembrete de atraso', options: numbers(1, 30, count => `${afterText(count)} do vencimento`) },
          ]}
          note="Vale para associados e alunos com mensalidade. Aulas avulsas ficam de fora."
        />
      )}
      {(dialog === 'credit' || dialog === 'reservation') && (
        <Politica
          {...form} title={dialog === 'credit' ? 'Lembrete de fiado' : 'Lembrete de reserva'}
          saved={dialog === 'credit' ? creditText(settings.creditWeekDay) : reservationText(settings.reservationReminderDays)}
          // A API grava as duas políticas juntas; a outra segue com o valor atual.
          save={(data, token) => whatsappService.saveNotificationPolicy({
            creditWeekDay: settings.creditWeekDay, reservationReminderDays: settings.reservationReminderDays, ...data,
          }, token)}
          fields={dialog === 'credit'
            ? [{ name: 'creditWeekDay', label: 'Dia da semana', options: weekDays.map((label, value) => ({ value, label })) }]
            : [{ name: 'reservationReminderDays', label: 'Quando lembrar', options: numbers(0, 7, reservationText) }]}
          note={dialog === 'credit' ? 'Uma vez por semana, para quem tem saldo de fiado. Mensalidades não entram neste lembrete.' : undefined}
        />
      )}
      {dialog === 'schedule' && <Horarios {...form} />}
    </>
  );
}
