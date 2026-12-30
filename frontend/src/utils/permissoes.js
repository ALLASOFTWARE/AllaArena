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
  'products.read': 'Consultar produtos e disponibilidade',
  'products.create': 'Cadastrar produtos',
  'products.update': 'Editar e inativar produtos',
  'products.categories.manage': 'Gerenciar categorias de produtos',
  'stock.read': 'Consultar histórico de estoque',
  'stock.adjust': 'Movimentar e ajustar estoque',
  'stock.policy.manage': 'Configurar política de estoque',
  'sales.read': 'Consultar comandas e vendas',
  'sales.open': 'Abrir comandas e vendas',
  'sales.edit': 'Lançar e editar itens de comandas',
  'sales.close': 'Fechar comandas e receber vendas',
  'sales.fiado': 'Registrar fiado em vendas',
  'sales.cancel': 'Cancelar comandas abertas',
  'sales.reverse': 'Estornar vendas fechadas',
  'sales.reopen': 'Reabrir vendas estornadas',
  'sales.discount': 'Conceder desconto no fechamento',
  'sales.transfer': 'Transferir itens entre comandas abertas',
  'tables.manage': 'Gerenciar mesas',
  'associations.read': 'Consultar associações',
  'associations.manage': 'Gerenciar grupos, planos e associados',
  'lessons.read': 'Consultar aulas e professores',
  'lessons.manage': 'Gerenciar professores, turmas e matrículas',
  'courts.read': 'Consultar quadras',
  'courts.manage': 'Cadastrar e gerenciar quadras',
  'reservations.read': 'Consultar agenda de quadras',
  'reservations.manage': 'Gerenciar reservas e horários',
  'whatsapp.read': 'Consultar WhatsApp',
  'whatsapp.manage': 'Configurar WhatsApp, autorizações e reenvios',
};

export function hasPermission(user, permission) {
  return user?.permissions?.includes(permission) ?? false;
}

// Áreas do sistema, na ordem do menu. `menu` é a permissão que faz a área
// aparecer no menu (basta uma); as mesmas condições estão em ArenaPanel.jsx.
// `note` avisa quando o servidor também limita a área pelo perfil.
export const permissionGroups = [
  {
    label: 'Comandas e vendas',
    menu: ['sales.read'],
    permissions: [
      'sales.read', 'sales.open', 'sales.edit', 'sales.close', 'sales.discount', 'sales.fiado',
      'sales.transfer', 'sales.cancel', 'sales.reverse', 'sales.reopen', 'tables.manage',
    ],
  },
  {
    label: 'Agenda e quadras',
    menu: ['courts.read'],
    permissions: ['courts.read', 'courts.manage', 'reservations.read', 'reservations.manage'],
  },
  { label: 'Clientes', menu: ['clients.read', 'clients.write'], permissions: ['clients.read', 'clients.write'] },
  {
    label: 'Produtos e estoque',
    menu: ['products.read'],
    permissions: [
      'products.read', 'products.create', 'products.update', 'products.categories.manage',
      'stock.read', 'stock.adjust', 'stock.policy.manage',
    ],
  },
  { label: 'Associações', menu: ['associations.read'], permissions: ['associations.read', 'associations.manage'] },
  { label: 'Aulas e professores', menu: ['lessons.read'], permissions: ['lessons.read', 'lessons.manage'] },
  {
    label: 'Caixas',
    menu: ['cash.read', 'cash.read.all'],
    permissions: [
      'cash.read', 'cash.read.all', 'cash.open', 'cash.close', 'cash.close.other',
      'cash.supply', 'cash.withdraw', 'cash.manage',
    ],
  },
  {
    label: 'Contas a receber',
    menu: ['charges.read'],
    permissions: [
      'charges.read', 'charges.create', 'charges.cancel',
      'payments.read', 'payments.receive', 'payments.reverse',
    ],
  },
  {
    label: 'Contas a pagar',
    menu: ['payables.read'],
    permissions: [
      'payables.read', 'payables.create', 'payables.update', 'payables.cancel', 'payables.pay',
      'payables.reverse', 'expenses.categories.manage', 'expenses.recurring.manage',
    ],
  },
  {
    label: 'WhatsApp',
    menu: ['whatsapp.read'],
    note: 'Só vale para Proprietário e Administrador.',
    permissions: ['whatsapp.read', 'whatsapp.manage'],
  },
  {
    label: 'Administração',
    permissions: ['users.read', 'users.manage', 'audit.read', 'arena.read', 'arena.edit'],
  },
];

const roleOrder = Object.keys(roleLabel);

export function sortRoles(roles) {
  return [...roles].sort((a, b) => roleOrder.indexOf(a.kind) - roleOrder.indexOf(b.kind));
}

// Áreas com algo liberado, mas sem a permissão que mostra a área no menu.
export function missingMenuPermission(group, selected) {
  return Boolean(group.menu) &&
    group.permissions.some(key => selected.has(key)) &&
    !group.menu.some(key => selected.has(key));
}

// Motivo para o perfil ficar só para consulta. O servidor continua decidindo.
export function roleLockReason(actor, role) {
  if (role.kind === actor.role) return 'Este é o seu perfil. Ninguém altera as permissões do próprio perfil.';
  if (['OWNER', 'ADMIN'].includes(role.kind) && actor.role !== 'OWNER') return 'Só o proprietário altera este perfil.';
  if (role.permissions.some(item => !hasPermission(actor, item.permission))) {
    return 'Este perfil tem permissões que você não tem, por isso só pode ser consultado.';
  }
  return '';
}

export function personLockReason(actor, person, permissions = []) {
  if (person.id === actor.id) return 'Esta é a sua conta. Ninguém altera o próprio acesso.';
  if (['OWNER', 'ADMIN'].includes(person.role?.kind) && actor.role !== 'OWNER') {
    return 'Só o proprietário altera o acesso desta pessoa.';
  }
  if (permissions.some(key => !hasPermission(actor, key))) {
    return 'Esta pessoa tem permissões que você não tem, por isso o acesso só pode ser consultado.';
  }
  return '';
}

export function assignableRoles(actor, roles) {
  if (!['OWNER', 'ADMIN'].includes(actor.role)) return [];
  return sortRoles(roles).filter(role =>
    (actor.role === 'OWNER' || !['OWNER', 'ADMIN'].includes(role.kind)) &&
    role.permissions.every(item => hasPermission(actor, item.permission))
  );
}

// Perfil somado às regras individuais, que sempre prevalecem.
export function effectivePermissions(rolePermissions, overrides) {
  const result = new Set(rolePermissions);
  for (const { permission, allowed } of overrides) {
    if (allowed) result.add(permission);
    else result.delete(permission);
  }
  return result;
}

export function permissionChanges(before, after) {
  return [...new Set([...before, ...after])]
    .filter(permission => before.has(permission) !== after.has(permission))
    .map(permission => ({ permission, allowed: after.has(permission) }));
}
