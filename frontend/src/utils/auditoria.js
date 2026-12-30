// Textos da auditoria. Cada operação vira uma frase: quem, o que fez, em quê.

const entities = {
  WhatsAppMessage: 'uma mensagem do WhatsApp',
  WhatsAppTemplate: 'um modelo de mensagem do WhatsApp',
  Client: 'um cliente',
  AssociationPlan: 'um plano de associação',
  AssociationGroup: 'um grupo de associação',
  AssociationMember: 'um associado',
  Teacher: 'um professor',
  LessonPlan: 'um plano de aula',
  LessonClass: 'uma turma',
  LessonSchedule: 'um horário de aula',
  LessonEnrollment: 'uma matrícula',
  LessonOccurrenceRelease: 'a liberação de um horário de aula',
  Court: 'uma quadra',
  CourtReservation: 'uma reserva',
  CourtGroupRelease: 'a liberação de um horário de grupo',
  SalesOrder: 'uma comanda ou venda',
  SalesOrderItem: 'um item de comanda',
  SalesCorrection: 'a correção de uma venda',
  DiningTable: 'uma mesa',
  Product: 'um produto',
  ProductCategory: 'uma categoria de produto',
  StockMovement: 'uma movimentação de estoque',
  CashRegister: 'um caixa',
  Charge: 'uma cobrança',
  Payment: 'um recebimento',
  Payable: 'uma despesa',
  PayablePayment: 'um pagamento de despesa',
  ExpenseCategory: 'uma categoria de despesa',
  ExpenseRule: 'uma despesa recorrente',
  ExpenseOccurrence: 'uma ocorrência de despesa recorrente',
  User: 'um usuário',
  Role: 'um perfil de acesso',
  Arena: 'as configurações da arena',
  WhatsAppConnection: 'a configuração do WhatsApp',
  WhatsAppPreference: 'a preferência de WhatsApp de um cliente',
  WhatsAppConnection: 'a configuração do WhatsApp',
  WhatsAppPreference: 'a preferência de WhatsApp de um cliente',
};

const verbs = {
  CREATE: 'cadastrou',
  UPDATE: 'alterou',
  CANCEL: 'cancelou',
  CLOSE: 'fechou',
  REVERSE: 'estornou',
  REOPEN: 'reabriu',
};

// Operações que não ficam naturais com verbo e registro.
const phrases = {
  'UPDATE:WhatsAppMessage': 'solicitou uma nova tentativa de envio pelo WhatsApp',
  'CREATE:SalesOrder': 'abriu uma comanda ou venda',
  'DISCOUNT:SalesOrder': 'deu desconto em uma comanda ou venda',
  'CREATE:SalesOrderItem': 'lançou um item em uma comanda',
  'CANCEL:SalesOrderItem': 'removeu um item de uma comanda',
  'TRANSFER:SalesItemTransfer': 'transferiu um item entre comandas',
  'CREATE:SalesCorrection': 'registrou a correção de uma venda',
  'CREATE:StockMovement': 'registrou uma movimentação de estoque',
  'CASH_OPEN:CashSession': 'abriu um caixa',
  'CASH_CLOSE:CashSession': 'fechou um caixa',
  'CASH_SUPPLY:CashMovement': 'fez um suprimento de caixa',
  'CASH_WITHDRAWAL:CashMovement': 'fez uma sangria de caixa',
  'CREATE:Charge': 'gerou uma cobrança',
  'CREATE:Payment': 'registrou um recebimento',
  'REVERSE:PaymentReversal': 'estornou um recebimento',
  'CREATE:PayablePayment': 'registrou um pagamento de despesa',
  'REVERSE:PayablePaymentReversal': 'estornou um pagamento de despesa',
  'CREATE:ExpenseOccurrence': 'gerou uma ocorrência de despesa recorrente',
  'CREATE:CourtReservation': 'reservou uma quadra',
  'CREATE:CourtGroupRelease': 'alterou a liberação de um horário de grupo',
  'CREATE:LessonOccurrenceRelease': 'alterou a liberação de um horário de aula',
  'CREATE:LessonEnrollment': 'fez uma matrícula',
  'UPDATE_PROFILE:User': 'alterou os dados de um usuário',
  'UPDATE_ACCESS:User': 'alterou o acesso de um usuário',
  'UPDATE_PERMISSIONS:User': 'alterou as permissões de um usuário',
  'UPDATE_ROLE_PERMISSIONS:Role': 'alterou as permissões de um perfil',
  'CREATE_ROLE:Role': 'criou um perfil de acesso',
  'CREATE:Arena': 'cadastrou a arena',
  'LOGIN:User': 'entrou no sistema',
  'LOGOUT:UserSession': 'saiu do sistema',
  'PASSWORD_CHANGE:User': 'trocou a própria senha',
  'PASSWORD_RESET:User': 'redefiniu a própria senha',
  'PASSWORD_RESET_REQUEST:User': 'pediu a recuperação da senha',
};

// Só o que costuma ser conferido recebe destaque na lista.
const highlights = {
  CANCEL: 'Cancelamento',
  REVERSE: 'Estorno',
  DISCOUNT: 'Desconto',
  REOPEN: 'Reabertura',
};

export const auditActions = [
  { value: '', label: 'Tudo' },
  { value: 'CANCEL', label: 'Cancelamentos' },
  { value: 'REVERSE', label: 'Estornos' },
  { value: 'DISCOUNT', label: 'Descontos' },
  { value: 'REOPEN', label: 'Reaberturas' },
  { value: 'CASH_WITHDRAWAL', label: 'Sangrias' },
  { value: 'CASH_CLOSE', label: 'Fechamentos de caixa' },
  { value: 'LOGIN', label: 'Entradas no sistema' },
];

export const auditEntities = [
  ['Atendimento', [
    ['SalesOrder', 'Comandas e vendas'], ['SalesOrderItem', 'Itens de comandas'],
    ['SalesItemTransfer', 'Transferências de itens'], ['SalesCorrection', 'Correções de vendas'],
    ['DiningTable', 'Mesas'], ['Client', 'Clientes'],
  ]],
  ['Agenda e quadras', [
    ['CourtReservation', 'Reservas'], ['Court', 'Quadras'], ['CourtGroupRelease', 'Horários de grupo liberados'],
  ]],
  ['Produtos e estoque', [
    ['Product', 'Produtos'], ['ProductCategory', 'Categorias de produtos'], ['StockMovement', 'Movimentações de estoque'],
  ]],
  ['Associações e aulas', [
    ['AssociationMember', 'Associados'], ['AssociationGroup', 'Grupos de associação'], ['AssociationPlan', 'Planos de associação'],
    ['LessonEnrollment', 'Matrículas'], ['LessonClass', 'Turmas'], ['LessonSchedule', 'Horários de aula'],
    ['LessonOccurrenceRelease', 'Horários de aula liberados'], ['LessonPlan', 'Planos de aula'], ['Teacher', 'Professores'],
  ]],
  ['Financeiro', [
    ['CashSession', 'Abertura e fechamento de caixa'], ['CashMovement', 'Suprimentos e sangrias'], ['CashRegister', 'Caixas cadastrados'],
    ['Charge', 'Cobranças'], ['Payment', 'Recebimentos'], ['PaymentReversal', 'Estornos de recebimentos'],
    ['Payable', 'Despesas'], ['PayablePayment', 'Pagamentos de despesas'], ['PayablePaymentReversal', 'Estornos de despesas'],
    ['ExpenseRule', 'Despesas recorrentes'], ['ExpenseOccurrence', 'Ocorrências de despesas recorrentes'], ['ExpenseCategory', 'Categorias de despesas'],
  ]],
  ['WhatsApp', [
    ['WhatsAppConnection', 'Configuração da conexão'],
    ['WhatsAppMessage', 'Mensagens WhatsApp'],
    ['WhatsAppTemplate', 'Modelos de mensagens'],
    ['WhatsAppPreference', 'Consentimento e preferências'],
  ]],
  ['WhatsApp', [
    ['WhatsAppConnection', 'Configuração da conexão'],
    ['WhatsAppPreference', 'Consentimento e preferências'],
  ]],
  ['Administração', [
    ['User', 'Usuários'], ['UserSession', 'Saídas do sistema'], ['Role', 'Perfis de acesso'],
    ['Arena', 'Configurações da arena'], ['Subscription', 'Assinatura'],
  ]],
];

export function describeAudit({ action, entity }) {
  const phrase = phrases[`${action}:${entity}`];
  if (phrase) return phrase;
  if (action?.startsWith('SUBSCRIPTION_')) return 'alterou a assinatura da arena';
  if (verbs[action] && entities[entity]) return `${verbs[action]} ${entities[entity]}`;
  return 'registrou uma operação';
}

export function auditHighlight(action) {
  return highlights[action] ?? null;
}

export function auditActor(event) {
  if (event.systemActor) return 'Sistema';
  return event.user?.name || event.platformUser?.name || 'Autor não identificado';
}

const dayKey = date => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

export function auditDayLabel(value, now = new Date()) {
  const date = new Date(value);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayKey(date) === dayKey(now)) return 'Hoje';
  if (dayKey(date) === dayKey(yesterday)) return 'Ontem';
  const label = date.toLocaleDateString('pt-BR', {
    weekday: 'long', day: 'numeric', month: 'long',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
  return label[0].toUpperCase() + label.slice(1);
}

// A API já devolve do mais recente para o mais antigo.
export function groupAuditByDay(events, now = new Date()) {
  const days = [];
  for (const event of events) {
    const key = dayKey(new Date(event.createdAt));
    if (days.at(-1)?.key !== key) days.push({ key, label: auditDayLabel(event.createdAt, now), events: [] });
    days.at(-1).events.push(event);
  }
  return days;
}
