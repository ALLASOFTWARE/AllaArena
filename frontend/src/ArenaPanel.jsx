import React, { useEffect } from 'react';

import {
  useLocation,
  useNavigate,
  matchPath,
} from 'react-router-dom';

// Layout

import DashboardLayout from './layouts/DashboardLayout.jsx';

// Componentes

import PermissaoRoute from './components/PermissaoRoute.jsx';

// Páginas

import Dashboard from './pages/Dashboard.jsx';
import Clientes from './pages/Clientes.jsx';
import FichaCliente from './pages/FichaCliente.jsx';
import Usuarios from './pages/Usuarios.jsx';
import Permissoes from './pages/Permissoes.jsx';
import Auditoria from './pages/Auditoria.jsx';
import Arena from './pages/Arena.jsx';
import Caixa from './pages/Caixa.jsx';
import ContasReceber from './pages/ContasReceber.jsx';
import ContasPagar from './pages/ContasPagar.jsx';
import Produtos from './pages/Produtos.jsx';
import Comandas from './pages/Comandas.jsx';
import Associacoes from './pages/Associacoes.jsx';

// Rotas e utilitários

import { arenaPaths } from './routes/paths.js';

const Agenda = React.lazy(() => import('./pages/Agenda.jsx'));
import { hasPermission } from './utils/permissoes.js';
import { reportTabs } from './utils/relatorios.js';
import { whatsappTabs } from './utils/whatsapp.js';

// Organização do menu. Itens sem permissão já foram removidos da lista.
// Grupos com collapsible ficam recolhidos até serem abertos ou visitados.
const menuGroups = [
  { label: null, ids: ['overview'] },
  {
    label: 'Atendimento',
    ids: ['sales', 'agenda', 'clients', 'products', 'associations', 'lessons'],
  },
  { label: 'Financeiro', ids: ['cash', 'receivables', 'payables', 'reports'] },
  {
    label: 'Administração',
    ids: ['whatsapp', 'users', 'permissions', 'audit', 'settings'],
    collapsible: true,
  },
];

// Nomes curtos do menu e dos atalhos. O título da página continua completo.
const shortLabels = {
  sales: 'Comandas',
  agenda: 'Agenda',
  products: 'Estoque',
  lessons: 'Aulas',
  cash: 'Caixa',
  receivables: 'A receber',
  payables: 'A pagar',
};

// Atalhos do rodapé no celular, por ordem de uso no atendimento.
const quickAccess = [
  'overview', 'sales', 'agenda', 'cash', 'clients', 'products', 'receivables',
];

const Aulas = React.lazy(() => import('./pages/Aulas.jsx'));
const Relatorios = React.lazy(() => import('./pages/Relatorios.jsx'));
const WhatsApp = React.lazy(() => import('./pages/WhatsApp.jsx'));

export function ArenaPanel({
  user,
  csrf,
  onLogout,
  onSessionEnded,
  onArenaUpdated,
}) {
  const location = useLocation();
  const navigate = useNavigate();

  // Permissões

  const canRead = hasPermission(
    user,
    'clients.read'
  );

  const canWrite = hasPermission(
    user,
    'clients.write'
  );

  const canAudit = hasPermission(
    user,
    'audit.read'
  );

  const canReadUsers = hasPermission(
    user,
    'users.read'
  );

  const canManageUsers = hasPermission(
    user,
    'users.manage'
  );

  const canReadCharges = hasPermission(
    user,
    'charges.read'
  );

  const canReadPayables = hasPermission(
    user,
    'payables.read'
  );

  const canReadCash =
  hasPermission(user, 'cash.read') ||
  hasPermission(user, 'cash.read.all');

  // Menu de navegação

  const menuItems = [
    {
      id: 'overview',
      label: 'Início',
    },

    ...(canRead || canWrite
      ? [
          {
            id: 'clients',
            label: 'Clientes',
          },
        ]
      : []),

    ...(hasPermission(user, 'courts.read')
      ? [{
          id: 'agenda',
          label: 'Agenda e quadras',
          description: 'Organize reservas e horários das quadras.',
        }]
      : []),

    ...(hasPermission(user, 'sales.read')
      ? [
          {
            id: 'sales',
            label: 'Comandas e vendas',
            description: 'Registre consumos, vendas diretas e pagamentos.',
          },
        ]
      : []),

    ...(hasPermission(user, 'associations.read')
      ? [{
          id: 'associations',
          label: 'Associações',
          description: 'Gerencie associados, grupos e mensalidades.',
        }]
      : []),

    ...(hasPermission(user, 'lessons.read')
      ? [{
          id: 'lessons',
          label: 'Aulas e professores',
          description: 'Gerencie professores, turmas e matrículas.',
        }]
      : []),

    ...(canReadCash
      ? [
          {
            id: 'cash',
            label: 'Caixas',
            description: 'Controle de abertura, movimentações e fechamento.',
          },
        ]
      : []),

    ...(canReadCharges
      ? [
          {
            id: 'receivables',
            label: 'Contas a receber',
            description: 'Gerencie cobranças e valores pendentes.',
          },
        ]
      : []),

      ...(canReadPayables
      ? [
          {
            id: 'payables',
            label: 'Contas a pagar',
            description: 'Gerencie despesas, pagamentos e vencimentos.',
          },
        ]
      : []),

    ...(reportTabs(user).length
      ? [{
          id: 'reports',
          label: 'Relatórios',
          description: 'Acompanhe os resultados da arena por período.',
        }]
      : []),

    ...(hasPermission(user, 'products.read')
      ? [
          {
            id: 'products',
            label: 'Produtos e estoque',
            description: 'Gerencie produtos, categorias e movimentações.',
          },
        ]
      : []),

    ...(whatsappTabs(user).length
      ? [{
          id: 'whatsapp',
          label: 'WhatsApp',
          description: 'Configure a conexão, os avisos e os modelos, e consulte as mensagens.',
        }]
      : []),

    ...(canReadUsers
      ? [
          {
            id: 'users',
            label: 'Usuários',
          },
        ]
      : []),

    ...(canReadUsers && canManageUsers
      ? [
          {
            id: 'permissions',
            label: 'Perfis e permissões',
            description: 'Escolha o que cada perfil e cada pessoa pode fazer.',
          },
        ]
      : []),

    ...(canAudit
      ? [
          {
            id: 'audit',
            label: 'Auditoria',
            description: 'Veja quem fez cada operação na arena e quando.',
          },
        ]
      : []),

    {
      id: 'settings',
      label: 'Configurações',
    },
  ];

  // Identificação da página atual

  const clientMatch = matchPath(
    { path: arenaPaths.clientDetail, end: true },
    location.pathname
  );

  const currentPage = clientMatch
    ? 'clients'
    : Object.keys(arenaPaths).find(
        key => key !== 'clientDetail' &&
          arenaPaths[key] === location.pathname
      ) || 'overview';

  // Navegação pelo menu

  function handleNavigation(page) {
    const allowed = menuItems.some(
      (item) => item.id === page
    );

    navigate(
      allowed
        ? arenaPaths[page]
        : arenaPaths.overview
    );
  }

  // Normalizar rotas desconhecidas

  useEffect(() => {
    const knownPath = Boolean(
      matchPath({ path: arenaPaths.clientDetail, end: true }, location.pathname)
    ) || Object.entries(arenaPaths).some(
      ([key, path]) => key !== 'clientDetail' && path === location.pathname
    );

    if (!knownPath) {
      navigate(arenaPaths.overview, {
        replace: true,
      });
    }
  }, [
    location.pathname,
    navigate,
  ]);

  // Identificação do contexto da sessão

  const sessionKey =
    `${user.arena.id}:${user.id}`;

  return (
    <DashboardLayout
      title={user.arena.name}
      subtitle="Painel operacional"
      userName={user.name}
      menuItems={menuItems.map(item => ({
        ...item,
        shortLabel: shortLabels[item.id],
      }))}
      menuGroups={menuGroups}
      quickAccess={quickAccess}
      activePage={currentPage}
      onNavigate={handleNavigation}
      onLogout={onLogout}
    >
      {/* Dashboard */}

      {currentPage === 'overview' && (
        <Dashboard
          key={sessionKey}
          user={user}
          menuItems={menuItems}
          onNavigate={handleNavigation}
        />
      )}

      {/* Clientes */}

      {currentPage === 'clients' && clientMatch && (
        <PermissaoRoute user={user} permission="clients.read">
          <FichaCliente
            key={`${sessionKey}:${clientMatch.params.clientId}`}
            clientId={clientMatch.params.clientId}
            user={user}
            csrf={csrf}
          />
        </PermissaoRoute>
      )}

      {currentPage === 'clients' && !clientMatch && (
        <PermissaoRoute
          user={user}
          permissions={[
            'clients.read',
            'clients.write',
          ]}
          mode="any"
        >
          <Clientes
            key={sessionKey}
            user={user}
            csrf={csrf}
          />
        </PermissaoRoute>
      )}

      {/* Associações */}

      {currentPage === 'associations' && (
        <PermissaoRoute user={user} permission="associations.read">
          <Associacoes key={sessionKey} user={user} csrf={csrf} />
        </PermissaoRoute>
      )}

      {/* Comandas e vendas */}

      {currentPage === 'agenda' && (
        <PermissaoRoute user={user} permission="courts.read">
          <React.Suspense fallback={<p>Carregando agenda...</p>}>
            <Agenda key={sessionKey} user={user} csrf={csrf} />
          </React.Suspense>
        </PermissaoRoute>
      )}

      {currentPage === 'sales' && (
        <PermissaoRoute user={user} permission="sales.read">
          <Comandas key={sessionKey} user={user} csrf={csrf} />
        </PermissaoRoute>
      )}

      {/* Controle de caixas */}

      {currentPage === 'lessons' && (
        <PermissaoRoute user={user} permission="lessons.read">
          <React.Suspense fallback={<p>Carregando...</p>}>
            <Aulas key={sessionKey} user={user} csrf={csrf} />
          </React.Suspense>
        </PermissaoRoute>
      )}

      {currentPage === 'cash' && (
        <PermissaoRoute
          user={user}
          permissions={[
            'cash.read',
            'cash.read.all',
          ]}
          mode="any"
        >
          <Caixa
            key={sessionKey}
            user={user}
            csrf={csrf}
          />
        </PermissaoRoute>
      )}

      {/* Contas a receber */}

      {currentPage === 'receivables' && (
        <PermissaoRoute
          user={user}
          permission="charges.read"
        >
          <ContasReceber
            key={sessionKey}
            user={user}
            csrf={csrf}
          />
        </PermissaoRoute>
      )}

      {/* Contas a pagar */}

      {currentPage === 'payables' && (
        <PermissaoRoute
          user={user}
          permission="payables.read"
        >
          <ContasPagar
            key={sessionKey}
            user={user}
            csrf={csrf}
          />
        </PermissaoRoute>
      )}

      {/* Relatórios: o acesso depende do perfil e muda por aba */}

      {currentPage === 'reports' && (
        <React.Suspense fallback={<p>Carregando relatórios...</p>}>
          <Relatorios key={sessionKey} user={user} />
        </React.Suspense>
      )}

      {/* Produtos e estoque */}

      {currentPage === 'products' && (
        <PermissaoRoute user={user} permission="products.read">
          <Produtos key={sessionKey} user={user} csrf={csrf} />
        </PermissaoRoute>
      )}

      {/* WhatsApp: o servidor também limita o acesso pelo perfil */}

      {currentPage === 'whatsapp' && (
        <React.Suspense fallback={<p>Carregando WhatsApp...</p>}>
          <WhatsApp key={sessionKey} user={user} csrf={csrf} />
        </React.Suspense>
      )}

      {/* Usuários */}

      {currentPage === 'users' && (
        <PermissaoRoute
          user={user}
          permission="users.read"
        >
          <Usuarios
            key={sessionKey}
            user={user}
            csrf={csrf}
          />
        </PermissaoRoute>
      )}

      {/* Perfis e permissões */}

      {currentPage === 'permissions' && (
        <PermissaoRoute
          user={user}
          permissions={[
            'users.read',
            'users.manage',
          ]}
          mode="all"
        >
          <Permissoes
            key={sessionKey}
            user={user}
            csrf={csrf}
          />
        </PermissaoRoute>
      )}

      {/* Auditoria */}

      {currentPage === 'audit' && (
        <PermissaoRoute
          user={user}
          permission="audit.read"
        >
          <Auditoria
            key={sessionKey}
            user={user}
          />
        </PermissaoRoute>
      )}

      {/* Configurações */}

      {currentPage === 'settings' && (
        <Arena
          key={sessionKey}
          user={user}
          csrf={csrf}
          onArenaUpdated={onArenaUpdated}
          onSessionEnded={onSessionEnded}
        />
      )}
    </DashboardLayout>
  );
}