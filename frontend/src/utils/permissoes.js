export const roleLabel = {
  OWNER: 'Proprietário',
  ADMIN: 'Administrador',
  FINANCE: 'Financeiro',
  ATTENDANT: 'Atendente',
  WAITER: 'Garçom',
  STOCK: 'Estoque',
};

export const permissionLabel = {
  'arena.read': 'Consultar arena',
  'arena.edit': 'Editar arena',
  'users.read': 'Consultar usuários',
  'users.manage': 'Gerenciar usuários',
  'clients.read': 'Consultar clientes',
  'clients.write': 'Gerenciar clientes',
  'audit.read': 'Consultar auditoria',
  'cash.read': 'Consultar próprio caixa',
  'cash.read.all': 'Consultar todos os caixas',
  'cash.manage': 'Gerenciar caixas',
  'cash.open': 'Abrir caixa',
  'cash.close': 'Fechar próprio caixa',
  'cash.close.other': 'Fechar caixa de outro funcionário',
  'cash.supply': 'Realizar suprimento',
  'cash.withdraw': 'Realizar sangria',
  'charges.read': 'Consultar contas a receber',
  'charges.create': 'Cadastrar cobranças',
  'charges.cancel': 'Cancelar cobranças',
  'payments.read': 'Consultar recebimentos',
  'payments.receive': 'Registrar recebimentos',
  'payments.reverse': 'Estornar recebimentos',
  'payables.read': 'Consultar contas a pagar',
  'payables.create': 'Cadastrar despesas',
  'payables.update': 'Editar despesas',
  'payables.cancel': 'Cancelar despesas',
  'payables.pay': 'Pagar despesas',
  'payables.reverse': 'Estornar pagamentos de despesas',
  'expenses.categories.manage': 'Gerenciar categorias de despesa',
  'expenses.recurring.manage': 'Gerenciar despesas recorrentes',
};

export function hasPermission(user, permission) {
  return user?.permissions?.includes(permission) ?? false;
}
