export const arenaPaths = {
  lessons: '/aulas',
  agenda: '/agenda',
  overview: '/dashboard',
  clients: '/clientes',
  users: '/usuarios',
  permissions: '/permissoes',
  audit: '/auditoria',
  settings: '/configuracoes',
  cash: '/caixas',
  receivables: '/contas-receber',
  payables: '/contas-pagar',
  reports: '/relatorios',
  whatsapp: '/whatsapp',
  products: '/produtos',
  sales: '/comandas',
  associations: '/associacoes',
  clientDetail: '/clientes/:clientId',
};

export function clientPath(id) {
  return arenaPaths.clientDetail.replace(':clientId', encodeURIComponent(id));
}

// Mensagens de um cliente no histórico do WhatsApp.
export function clientMessagesPath(id) {
  return `${arenaPaths.whatsapp}?aba=historico&cliente=${encodeURIComponent(id)}`;
}

export const platformPaths = {
  overview: '/plataforma/dashboard',
  arenas: '/plataforma/arenas',
  plans: '/plataforma/planos',
  subscriptions: '/plataforma/assinaturas',
  audit: '/plataforma/auditoria',
  settings: '/plataforma/configuracoes',
};

export const authPaths = {
  login: '/login',
  platformLogin: '/plataforma/login',
  resetPassword: '/redefinir-senha',
  platformResetPassword: '/redefinir-senha-plataforma',
};