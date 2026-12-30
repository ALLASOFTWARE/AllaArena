import { hasPermission } from './permissoes.js';
import { formatPhone } from './clientes.js';

// Textos e regras de tela do WhatsApp. Contrato em docs/api-whatsapp.md;
// quem decide acesso, consentimento e envio é sempre o servidor.

// Acesso: além da permissão, o servidor exige perfil Proprietário ou Administrador.

const allowed = (user, permissions) =>
  ['OWNER', 'ADMIN'].includes(user?.role) &&
  permissions.every(permission => hasPermission(user, permission));

export function whatsappAccess(user) {
  return {
    read: allowed(user, ['whatsapp.read']),
    manage: allowed(user, ['whatsapp.read', 'whatsapp.manage']),
    messages: allowed(user, ['whatsapp.read', 'clients.read']),
    retry: allowed(user, ['whatsapp.read', 'whatsapp.manage', 'clients.read']),
    preference: allowed(user, ['whatsapp.read', 'clients.read']),
    editPreference: allowed(user, ['whatsapp.read', 'whatsapp.manage', 'clients.read', 'clients.write']),
  };
}

export function whatsappTabs(user) {
  const access = whatsappAccess(user);
  if (!access.read) return [];
  return [
    { value: 'conexao', label: 'Conexão' },
    { value: 'avisos', label: 'Avisos' },
    { value: 'modelos', label: 'Modelos' },
    ...(access.messages ? [{ value: 'historico', label: 'Histórico' }] : []),
  ];
}

// Conexão

export const connectionStatus = {
  NOT_CONFIGURED: { label: 'Não configurada', tone: 'neutral' },
  CONNECTING: { label: 'Conectando', tone: 'info' },
  CONNECTED: { label: 'Conectada', tone: 'success' },
  DISCONNECTED: { label: 'Desconectada', tone: 'neutral' },
  ERROR: { label: 'Com erro', tone: 'danger' },
};

const checkReasons = {
  MISSING_CONFIGURATION: 'Faltam o endereço ou a chave de acesso.',
  INVALID_CONFIGURATION: 'O servidor do Alla Arena não conseguiu usar o endereço ou a chave salvos. Informe os dados de novo.',
  AUTH_FAILED: 'A Evolution API recusou a chave de acesso.',
  INSTANCE_NOT_FOUND: 'A instância desta arena não existe na Evolution API.',
  INVALID_INSTANCE: 'A instância encontrada não é a desta arena.',
  UNSUPPORTED_VERSION: 'A versão instalada da Evolution API não é a prevista pelo Alla Arena.',
  UNSUPPORTED_INTEGRATION: 'A instância não usa a API oficial do WhatsApp (WhatsApp Business).',
  CONNECTION_REFUSED: 'O WhatsApp recusou a conexão desta instância.',
  INVALID_RESPONSE: 'O endereço respondeu, mas não como a Evolution API.',
  PROVIDER_UNAVAILABLE: 'A Evolution API não respondeu. Confira o endereço e se o servidor está no ar.',
  TIMEOUT: 'A Evolution API demorou demais para responder.',
};

export function checkFeedback({ settings, reason }) {
  if (settings.status === 'CONNECTED') {
    return { type: 'success', text: 'Conexão verificada. O envio automático está desligado.' };
  }
  if (reason) return { type: 'error', text: checkReasons[reason] ?? 'A verificação encontrou um erro na conexão.' };
  if (settings.status === 'CONNECTING') {
    return { type: 'error', text: 'A instância ainda está conectando. Verifique de novo em instantes.' };
  }
  return { type: 'error', text: 'A Evolution API respondeu, mas o WhatsApp desta arena está desconectado.' };
}

const localHosts = ['localhost', '127.0.0.1'];

function parseUrl(value) {
  try { return new URL(value.trim()); }
  catch { return null; }
}

const comparableUrl = value => {
  const url = parseUrl(value ?? '');
  return url ? url.origin + url.pathname.replace(/\/+$/, '') : '';
};

export function connectionFormData(form, settings) {
  const errors = {};
  const url = parseUrl(form.baseUrl);
  const apiKey = form.apiKey.trim();
  const changedUrl = comparableUrl(form.baseUrl) !== comparableUrl(settings.baseUrl);

  if (!url) errors.baseUrl = 'Informe o endereço completo, começando com https://.';
  else if (url.protocol !== 'https:' && !(url.protocol === 'http:' && localHosts.includes(url.hostname))) {
    errors.baseUrl = 'Use um endereço que comece com https://.';
  }
  if (!apiKey && !settings.hasApiKey) errors.apiKey = 'Informe a chave de acesso.';
  else if (!apiKey && changedUrl) errors.apiKey = 'Para trocar o endereço, informe a chave de novo.';
  else if (apiKey && !/^[!-~]{1,1024}$/.test(apiKey)) errors.apiKey = 'A chave não pode ter espaços nem acentos.';

  return {
    errors,
    data: {
      expectedVersion: settings.version,
      baseUrl: form.baseUrl.trim(),
      // Chave vazia não é enviada: assim o servidor mantém a que já está salva.
      ...(apiKey ? { apiKey } : {}),
      windowStartMinute: settings.windowStartMinute,
      windowEndMinute: settings.windowEndMinute,
      defaultSendMinute: settings.defaultSendMinute,
    },
  };
}

// Horários: a API usa minutos desde a meia-noite, no horário de Brasília.

export function minuteToTime(minute) {
  const value = minute % 1440;
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

export function timeToMinute(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value ?? '');
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function windowText({ windowStartMinute, windowEndMinute }) {
  const end = windowEndMinute === 1440 ? 'à meia-noite' : `às ${minuteToTime(windowEndMinute)}`;
  return `Das ${minuteToTime(windowStartMinute)} ${end}`;
}

export function scheduleFormData(form, settings) {
  const errors = {};
  const start = timeToMinute(form.start);
  // No campo de hora, 00:00 no fim significa o fim do dia.
  const end = timeToMinute(form.end) === 0 ? 1440 : timeToMinute(form.end);
  const send = timeToMinute(form.send);

  if (start === null) errors.start = 'Informe o horário.';
  if (end === null) errors.end = 'Informe o horário.';
  else if (start !== null && start >= end) errors.end = 'O fim precisa ser depois do início.';
  if (send === null) errors.send = 'Informe o horário.';
  else if (!errors.start && !errors.end && (send < start || send >= end)) {
    errors.send = 'Escolha um horário dentro do período de envio.';
  }

  return {
    errors,
    data: {
      expectedVersion: settings.version,
      baseUrl: settings.baseUrl,
      windowStartMinute: start,
      windowEndMinute: end,
      defaultSendMinute: send,
    },
  };
}

// Políticas

export const weekDays = [
  'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado',
];

const days = count => (count === 1 ? '1 dia' : `${count} dias`);

export const creditText = day => `${day === 0 || day === 6 ? 'Todo' : 'Toda'} ${weekDays[day].toLowerCase()}`;

export const reservationText = count => (count === 0 ? 'No dia da reserva' : `${days(count)} antes da reserva`);

export const beforeText = count => `${days(count)} antes`;
export const afterText = count => `${days(count)} depois`;

// Modelos, na ordem da API.

export const messageKinds = {
  MONTHLY_BEFORE_DUE: 'Mensalidade a vencer',
  MONTHLY_DUE: 'Mensalidade no vencimento',
  MONTHLY_OVERDUE: 'Mensalidade vencida',
  CREDIT_REMINDER: 'Lembrete de fiado',
  RESERVATION_CONFIRMATION: 'Confirmação de reserva',
  RESERVATION_REMINDER: 'Lembrete de reserva',
  PAYMENT_CONFIRMATION: 'Confirmação de pagamento',
  BIRTHDAY: 'Aniversário',
};

export const parameterLabel = {
  CLIENT_NAME: 'Nome do cliente',
  ARENA_NAME: 'Nome da arena',
  DUE_DATE: 'Data de vencimento',
  AMOUNT_DUE: 'Valor em aberto',
  CREDIT_BALANCE: 'Saldo de fiado',
  RESERVATION_DATE: 'Data da reserva',
  RESERVATION_START: 'Início da reserva',
  RESERVATION_END: 'Fim da reserva',
  COURT_NAME: 'Quadra',
  PAYMENT_AMOUNT: 'Valor pago',
  PAYMENT_DATE: 'Data do pagamento',
};

export const MAX_PARAMETERS = 12;

const languages = [
  ['pt_BR', 'Português (Brasil)'], ['pt_PT', 'Português (Portugal)'],
  ['en', 'Inglês'], ['en_US', 'Inglês (Estados Unidos)'], ['es', 'Espanhol'],
];

// Um idioma já salvo fora da lista continua disponível.
export function languageOptions(current) {
  const options = languages.map(([value, label]) => ({ value, label: `${label}, ${value}` }));
  return options.some(option => option.value === current) ? options : [...options, { value: current, label: current }];
}

export function templateState(template) {
  if (!template?.providerName) return { label: 'Não configurado', tone: 'neutral' };
  return template.enabled ? { label: 'Ativo', tone: 'success' } : { label: 'Desligado', tone: 'neutral' };
}

export function moveItem(items, index, offset) {
  const target = index + offset;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function templateFormData(form, template) {
  const providerName = form.providerName.trim();
  const errors = {};
  if (!providerName) errors.providerName = 'Informe o nome do modelo.';
  else if (!/^[a-z0-9_]{1,120}$/.test(providerName)) {
    errors.providerName = 'Use só letras minúsculas sem acento, números e _ (até 120).';
  }
  return {
    errors,
    data: {
      expectedVersion: template.version,
      providerName,
      language: form.language,
      bodyParameters: form.bodyParameters,
      enabled: form.enabled,
    },
  };
}

// Histórico

export const messageStatus = {
  PENDING: { label: 'Aguardando envio', tone: 'neutral', help: 'Está na fila. Ainda não foi enviada.' },
  PROCESSING: { label: 'Em processamento', tone: 'info', help: 'O sistema está tratando esta mensagem agora.' },
  RETRY_WAIT: { label: 'Nova tentativa agendada', tone: 'warning', help: 'O sistema vai tentar de novo.' },
  ACCEPTED: { label: 'Aceita pelo provedor', tone: 'info', help: 'O provedor recebeu o pedido. Isso ainda não quer dizer que o cliente recebeu.' },
  DELIVERED: { label: 'Entregue', tone: 'success', help: 'Chegou ao aparelho do cliente.' },
  READ: { label: 'Lida', tone: 'success', help: 'O cliente abriu a mensagem.' },
  FAILED: { label: 'Falha', tone: 'danger', help: 'A mensagem não foi entregue.' },
  UNKNOWN: { label: 'Resultado desconhecido', tone: 'warning', help: 'Não dá para saber se o cliente recebeu. Para não mandar em dobro, o reenvio fica bloqueado.' },
  CANCELED: { label: 'Cancelada', tone: 'neutral', help: 'Saiu da fila e não será enviada.' },
};

const messageErrors = {
  PREPARATION_FAILED: 'O sistema não conseguiu preparar a mensagem.',
  TEMPLATE_VERIFICATION_FAILED: 'Não foi possível conferir o modelo no provedor.',
  TEMPLATE_NOT_APPROVED: 'O modelo não está aprovado no provedor ou é diferente do cadastrado aqui.',
  TEMPLATE_NOT_VERIFIED: 'O modelo não estava conferido na hora do envio.',
  LEASE_INSUFFICIENT: 'Não houve tempo para concluir o envio com segurança.',
  LEASE_EXPIRED: 'O processamento foi interrompido.',
  LEASE_LOST: 'O processamento foi interrompido.',
  AUTOMATION_DISABLED: 'O envio automático foi desligado.',
  CONNECTION_DISABLED: 'A conexão ou o envio automático estava desligado.',
  DELIVERY_DISABLED: 'O envio não está autorizado no servidor.',
  CONFIGURATION_CHANGED: 'A configuração mudou durante o processamento.',
  INVALID_CONFIGURATION: 'A configuração da conexão não pôde ser usada.',
  MESSAGE_EXPIRED: 'O horário ou a data de envio passou.',
  SUBSCRIPTION_INACTIVE: 'A assinatura da arena não estava vigente.',
  TEMPLATE_CHANGED: 'O modelo foi alterado depois de a mensagem entrar na fila.',
  CONSENT_REQUIRED: 'O cliente não tinha autorização válida.',
  BIRTHDAY_CONSENT_REQUIRED: 'O cliente não tinha autorização para mensagem de aniversário.',
  SOURCE_INELIGIBLE: 'A cobrança, reserva ou pagamento mudou e o aviso deixou de valer.',
  INVALID_PARAMETERS: 'Faltaram dados para preencher o modelo.',
  INVALID_PAYLOAD: 'Faltaram dados para preencher o modelo.',
  PROVIDER_REPORTED_FAILURE: 'O provedor informou falha na entrega.',
  PROVIDER_HTTP_ERROR: 'O provedor respondeu com erro.',
  PROVIDER_TIMEOUT: 'O provedor demorou demais para responder.',
  PROVIDER_RESULT_NOT_RETRYABLE: 'O provedor devolveu um resultado que não permite nova tentativa.',
  INVALID_PROVIDER_RESPONSE: 'O provedor devolveu uma resposta que o sistema não reconhece.',
  DELIVERY_RESULT_UNKNOWN: 'O envio foi interrompido antes de o provedor confirmar.',
};

export const messageErrorText = code => (code ? messageErrors[code] ?? `Motivo informado pelo sistema: ${code}.` : '');

export function historyQuery(params) {
  const page = params.get('pagina') ?? '';
  const status = params.get('situacao') ?? '';
  const kind = params.get('tipo') ?? '';
  const clientId = params.get('cliente') ?? '';
  return {
    page: /^[1-9]\d{0,3}$/.test(page) ? Number(page) : 1,
    status: Object.hasOwn(messageStatus, status) ? status : '',
    kind: Object.hasOwn(messageKinds, kind) ? kind : '',
    clientId: /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(clientId) ? clientId : '',
  };
}

export function retryReasonError(value) {
  const length = value.trim().length;
  if (length < 5) return 'Escreva o motivo com pelo menos 5 letras.';
  return length > 300 ? 'Use até 300 letras.' : '';
}

// Preferência do cliente

// A API devolve o telefone como +55 e DDD; a tela mostra como no cadastro.
export const formatWhatsAppPhone = value => formatPhone(String(value ?? '').replace(/^\+55/, ''));

export function preferenceSummary(preference) {
  if (preference.needsReconsent) return { label: 'O telefone mudou: peça nova autorização', tone: 'warning' };
  if (preference.consentStatus === 'REVOKED') return { label: 'Autorização retirada', tone: 'neutral' };
  if (preference.consentStatus !== 'GRANTED') return { label: 'Sem autorização registrada', tone: 'neutral' };
  if (!preference.enabled) return { label: 'Autorizado, avisos desligados', tone: 'neutral' };
  return preference.eligible
    ? { label: 'Autorizado, avisos ligados', tone: 'success' }
    : { label: 'Avisos ligados, mas o cadastro não permite envio', tone: 'warning' };
}

// O que a tela oferece em cada situação. O servidor confere tudo de novo.
export function preferenceActions(preference, clientActive) {
  const granted = preference.consentStatus === 'GRANTED' && !preference.needsReconsent;
  return {
    grant: clientActive && Boolean(preference.phone) && !granted,
    revoke: preference.consentStatus === 'GRANTED',
    enable: clientActive && granted && !preference.enabled,
    disable: preference.enabled,
    birthdayGrant: clientActive && granted && preference.birthdayConsentStatus !== 'GRANTED',
    birthdayRevoke: preference.birthdayConsentStatus === 'GRANTED',
  };
}

// Erros

const errorDetails = {
  'Acesso negado': 'Seu acesso não permite esta operação.',
  'Assinatura vigente necessária': 'A assinatura da arena não está vigente. Regularize para continuar.',
  'Servidor Evolution não autorizado': 'Este endereço não está na lista autorizada no servidor do Alla Arena. Peça a liberação a quem cuida da instalação.',
  'Envio WhatsApp ainda não homologado': 'O envio pelo WhatsApp ainda não foi homologado neste servidor, por isso continua bloqueado.',
  'Aguarde antes de verificar novamente': 'Aguarde 15 segundos entre uma verificação e outra.',
  'Verifique a conexão novamente': 'A verificação da conexão venceu. Verifique de novo e ligue em até 5 minutos.',
  'Credenciais ou servidor inválidos': 'O endereço ou a chave salvos não puderam ser usados. Informe os dados de novo.',
  'Automação WhatsApp indisponível': 'O envio automático está desligado, ou foi ligado depois desta mensagem.',
  'Mensagem fora do período de envio': 'Esta mensagem só podia ser enviada no dia dela e dentro do horário de envio.',
  'Modelo da mensagem foi alterado': 'O modelo mudou depois desta mensagem, por isso ela não pode ser reenviada.',
  'Mensagem não elegível para reenvio': 'Esta mensagem não pode mais ser reenviada.',
  'Mensagem alterada. Atualize os dados': 'A situação da mensagem mudou. Confira antes de tentar de novo.',
  'Cliente sem consentimento válido': 'O cliente não tem autorização válida para receber esta mensagem.',
  'Telefone ou cadastro não autorizado': 'O telefone ou a situação do cliente mudou. Confira o cadastro.',
  'Consentimento geral válido necessário': 'Antes, o cliente precisa ter a autorização geral válida.',
  'Consentimento válido necessário': 'Antes, o cliente precisa ter a autorização geral válida.',
};

// Duas pessoas editando: a API recusa a gravação com base em dados antigos.
export const isVersionConflict = error =>
  error?.status === 409 && error.detail === 'Configuração alterada. Atualize os dados';

export function whatsappError(error) {
  if (!error?.status) return 'Sem resposta do servidor. Confira a conexão e atualize a tela antes de tentar de novo.';
  if (isVersionConflict(error)) {
    return 'Outra pessoa mudou estes dados. A tela foi atualizada: confira e tente de novo.';
  }
  if (Object.hasOwn(errorDetails, error.detail ?? '')) return errorDetails[error.detail];
  if (error.status === 429) return 'Muitas tentativas seguidas. Aguarde um pouco e tente de novo.';
  if (error.status === 503) return 'O servidor do Alla Arena ainda não está preparado para esta operação do WhatsApp. Fale com quem cuida da instalação.';
  return error.detail || 'Não foi possível concluir. Atualize a tela e tente de novo.';
}
