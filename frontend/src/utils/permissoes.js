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
};

export function hasPermission(user, permission) {
  return user?.permissions?.includes(permission) ?? false;
}
