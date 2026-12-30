import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  checkFeedback, connectionFormData, connectionStatus, historyQuery, isVersionConflict, languageOptions, messageErrorText,
  messageKinds, messageStatus, minuteToTime, moveItem, parameterLabel, preferenceActions, preferenceSummary, retryReasonError,
  scheduleFormData, templateFormData, templateState, whatsappAccess, whatsappError, whatsappTabs, windowText, formatWhatsAppPhone,
} from '../frontend/src/utils/whatsapp.js';
import { auditEntities } from '../frontend/src/utils/auditoria.js';
import { parseWhatsAppPreference, parseWhatsAppSettings } from '../src/validators/whatsappValidator.js';
import { parseTemplateSettings, templateParameters } from '../src/validators/whatsappTemplateValidator.js';
import { safeRetryErrorCodes } from '../src/utils/whatsappRetry.js';

const permissions = ['whatsapp.read', 'whatsapp.manage', 'clients.read', 'clients.write'];
const user = (role, list = permissions) => ({ role, permissions: list });
const settings = {
  version: 3, baseUrl: 'https://evolution.example.invalid', hasApiKey: true,
  windowStartMinute: 480, windowEndMinute: 1080, defaultSendMinute: 540,
};
const phone = '+5583999991234';
const preference = values => ({
  phone, enabled: false, consentStatus: 'NOT_RECORDED', birthdayConsentStatus: 'NOT_RECORDED',
  eligible: false, birthdayEligible: false, needsReconsent: false, version: 0, ...values,
});

test('acesso exige perfil e permissões efetivas, como no servidor', () => {
  assert.ok(Object.values(whatsappAccess(user('OWNER'))).every(Boolean));
  for (const role of ['FINANCE', 'ATTENDANT', 'WAITER', 'STOCK']) {
    assert.ok(Object.values(whatsappAccess(user(role))).every(value => !value));
    assert.deepEqual(whatsappTabs(user(role)), []);
  }
  const reader = whatsappAccess(user('ADMIN', ['whatsapp.read']));
  assert.deepEqual(reader, { read: true, manage: false, messages: false, retry: false, preference: false, editPreference: false });
  assert.deepEqual(whatsappTabs(user('ADMIN', ['whatsapp.read'])).map(tab => tab.value), ['conexao', 'avisos', 'modelos']);
  assert.equal(whatsappAccess(user('ADMIN', ['whatsapp.manage', 'clients.read'])).manage, false);
  assert.equal(whatsappAccess(user('ADMIN', ['whatsapp.read', 'whatsapp.manage', 'clients.read'])).editPreference, false);
  assert.equal(whatsappAccess(null).read, false);
});

test('chave vazia nunca é enviada e a troca de endereço pede a chave', () => {
  const same = connectionFormData({ baseUrl: 'https://evolution.example.invalid/', apiKey: '  ' }, settings);
  assert.deepEqual(same.errors, {});
  assert.equal('apiKey' in same.data, false);
  parseWhatsAppSettings(same.data);

  assert.ok(connectionFormData({ baseUrl: 'https://outro.example.invalid', apiKey: '' }, settings).errors.apiKey);
  assert.ok(connectionFormData({ baseUrl: settings.baseUrl, apiKey: '' }, { ...settings, hasApiKey: false }).errors.apiKey);
  assert.ok(connectionFormData({ baseUrl: settings.baseUrl, apiKey: 'com espaço' }, settings).errors.apiKey);
  for (const baseUrl of ['', 'evolution', 'http://evolution.example.invalid', 'javascript:alert(1)']) {
    assert.ok(connectionFormData({ baseUrl, apiKey: 'chave' }, settings).errors.baseUrl, baseUrl);
  }
  const changed = connectionFormData({ baseUrl: 'http://127.0.0.1:8080', apiKey: 'chave' }, settings);
  assert.deepEqual(changed.errors, {});
  assert.equal(parseWhatsAppSettings(changed.data).apiKey, 'chave');
});

test('horários convertem para minutos e aceitam o fim do dia', () => {
  assert.equal(minuteToTime(545), '09:05');
  assert.equal(windowText({ windowStartMinute: 480, windowEndMinute: 1440 }), 'Das 08:00 à meia-noite');
  const { errors, data } = scheduleFormData({ start: '08:00', end: '00:00', send: '23:59' }, settings);
  assert.deepEqual(errors, {});
  assert.equal(data.windowEndMinute, 1440);
  assert.equal('apiKey' in data, false);
  parseWhatsAppSettings(data);
  assert.ok(scheduleFormData({ start: '10:00', end: '09:00', send: '10:00' }, settings).errors.end);
  assert.ok(scheduleFormData({ start: '08:00', end: '18:00', send: '18:00' }, settings).errors.send);
  assert.ok(scheduleFormData({ start: '', end: '18:00', send: '09:00' }, settings).errors.start);
});

test('os oito tipos e todas as variáveis da API têm nome na tela', () => {
  assert.deepEqual(Object.keys(messageKinds), Object.keys(templateParameters));
  for (const key of Object.values(templateParameters).flat()) assert.ok(parameterLabel[key], key);
});

test('modelo segue o contrato, inclusive sem variáveis', () => {
  const template = { version: 0 };
  const form = { providerName: ' mensalidade_1 ', language: 'pt_BR', bodyParameters: ['AMOUNT_DUE', 'CLIENT_NAME'], enabled: false };
  const { errors, data } = templateFormData(form, template);
  assert.deepEqual(errors, {});
  assert.deepEqual(parseTemplateSettings('MONTHLY_DUE', data), data);
  parseTemplateSettings('BIRTHDAY', templateFormData({ ...form, bodyParameters: [] }, template).data);
  for (const providerName of ['', 'Nome', 'ação', 'com espaço', 'a'.repeat(121)]) {
    assert.ok(templateFormData({ ...form, providerName }, template).errors.providerName);
  }
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, -1), ['a', 'c', 'b']);
  assert.deepEqual(moveItem(['a', 'b'], 0, -1), ['a', 'b']);
  assert.equal(templateState({ id: 'MONTHLY_DUE', providerName: null, enabled: false }).label, 'Não configurado');
  assert.ok(languageOptions('fr').some(option => option.value === 'fr'));
  for (const { value } of languageOptions('pt_BR')) assert.match(value, /^[a-z]{2,3}(_[A-Z]{2})?$/);
});

test('situações do banco têm rótulo e aceite não é apresentado como entrega', () => {
  const schema = readFileSync('prisma/schema.prisma', 'utf8');
  const values = name => schema.match(new RegExp(`enum ${name} \\{([^}]*)\\}`))[1].trim().split(/\s+/);
  assert.deepEqual(Object.keys(messageStatus).sort(), values('WhatsAppMessageStatus').sort());
  assert.deepEqual(Object.keys(connectionStatus).sort(), values('WhatsAppConnectionStatus').sort());
  assert.notEqual(messageStatus.ACCEPTED.tone, messageStatus.DELIVERED.tone);
  for (const code of safeRetryErrorCodes) assert.doesNotMatch(messageErrorText(code), /informado pelo sistema/);
  assert.match(messageErrorText('NOVO_CODIGO'), /NOVO_CODIGO/);
});

test('conexão verificada não é apresentada como envio ligado', () => {
  assert.match(checkFeedback({ settings: { status: 'CONNECTED' }, reason: null }).text, /envio automático está desligado/);
  for (const [status, reason] of [['ERROR', 'TIMEOUT'], ['ERROR', 'DESCONHECIDO'], ['DISCONNECTED', null], ['CONNECTING', null]]) {
    assert.equal(checkFeedback({ settings: { status }, reason }).type, 'error');
  }
});

test('filtros inválidos do endereço são ignorados', () => {
  const read = query => historyQuery(new URLSearchParams(query));
  assert.deepEqual(read('pagina=0&situacao=X&tipo=toString&cliente=1'), { page: 1, status: '', kind: '', clientId: '' });
  const id = '3fdb3c4a-9c88-463e-8cd2-04ece47c5cf2';
  assert.deepEqual(read(`pagina=2&situacao=FAILED&tipo=BIRTHDAY&cliente=${id}`), { page: 2, status: 'FAILED', kind: 'BIRTHDAY', clientId: id });
  assert.equal(read('pagina=10000').page, 1);
});

test('motivo do reenvio respeita os limites da API', () => {
  assert.ok(retryReasonError('  oi  '));
  assert.equal(retryReasonError('Falha corrigida'), '');
  assert.ok(retryReasonError('a'.repeat(301)));
});

test('aniversário só é oferecido depois da autorização geral, e nada é presumido', () => {
  const none = preferenceActions(preference(), true);
  assert.deepEqual(none, { grant: true, revoke: false, enable: false, disable: false, birthdayGrant: false, birthdayRevoke: false });
  const granted = preferenceActions(preference({ consentStatus: 'GRANTED' }), true);
  assert.equal(granted.enable, true);
  assert.equal(granted.birthdayGrant, true);
  assert.equal(granted.grant, false);
  const stale = preferenceActions(preference({ consentStatus: 'GRANTED', needsReconsent: true }), true);
  assert.equal(stale.grant, true);
  assert.equal(stale.birthdayGrant, false);
  assert.equal(preferenceActions(preference({ phone: null }), true).grant, false);
  // Cliente inativo: só é possível retirar.
  assert.deepEqual(preferenceActions(preference({ consentStatus: 'GRANTED', enabled: true, birthdayConsentStatus: 'GRANTED' }), false),
    { grant: false, revoke: true, enable: false, disable: true, birthdayGrant: false, birthdayRevoke: true });
  parseWhatsAppPreference({ expectedVersion: 0, action: 'BIRTHDAY_GRANT', consentPhone: phone, consentSource: 'Balcão' });
});

test('resumo do cliente separa autorização e avisos', () => {
  assert.match(preferenceSummary(preference()).label, /Sem autorização/);
  assert.match(preferenceSummary(preference({ consentStatus: 'GRANTED' })).label, /desligados/);
  assert.match(preferenceSummary(preference({ consentStatus: 'GRANTED', enabled: true, eligible: true })).label, /ligados/);
  assert.match(preferenceSummary(preference({ consentStatus: 'REVOKED', needsReconsent: true })).label, /telefone mudou/);
  assert.equal(formatWhatsAppPhone(phone), '(83) 99999-1234');
});

test('erros do servidor viram orientação', () => {
  const conflict = { status: 409, detail: 'Configuração alterada. Atualize os dados' };
  assert.equal(isVersionConflict(conflict), true);
  assert.equal(isVersionConflict({ status: 409, detail: 'Configure a conexão primeiro' }), false);
  assert.match(whatsappError({ status: 409, detail: 'Envio WhatsApp ainda não homologado' }), /bloqueado/);
  assert.match(whatsappError({ status: 429 }), /Aguarde/);
  assert.match(whatsappError({ status: 503 }), /servidor do Alla Arena/);
  assert.match(whatsappError({ status: 403, detail: 'Acesso negado' }), /não permite/);
  assert.match(whatsappError(new TypeError('fetch')), /Sem resposta/);
  // As mensagens traduzidas precisam existir no servidor.
  const source = readFileSync('frontend/src/utils/whatsapp.js', 'utf8').match(/const errorDetails = \{([\s\S]*?)\n\};/)[1];
  const server = ['services/whatsappService.js', 'validators/whatsappValidator.js', 'services/assinaturaService.js', 'services/financeiroAccessService.js']
    .map(file => readFileSync(`src/${file}`, 'utf8')).join('');
  for (const [, key] of source.matchAll(/^ {2}'([^']+)':/gm)) assert.ok(server.includes(`'${key}'`), key);
});

test('áreas da auditoria não se repetem', () => {
  const labels = auditEntities.map(([label]) => label);
  assert.equal(new Set(labels).size, labels.length);
});
