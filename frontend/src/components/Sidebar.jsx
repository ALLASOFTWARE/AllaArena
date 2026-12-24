import { GraduationCap } from 'lucide-react';

import React from 'react';
import { CalendarDays as AgendaIcon } from 'lucide-react';

import {
  LayoutDashboard,
  Building2,
  Users,
  UserRoundCog,
  ShieldCheck,
  ClipboardList,
  Settings,
  CreditCard,
  Layers3,
  LogOut,
  X,
  ChevronRight,
  Wallet,
  HandCoins,
  Receipt,
  Package,
  ShoppingBag,
} from 'lucide-react';

import BrandLogo from './BrandLogo.jsx';

export function getMenuIcon(item) {
  if (item.id === 'agenda') return AgendaIcon;
  const label = item.label.toLowerCase();
  if (item.id === 'lessons') return GraduationCap;

  if (label.includes('visão')) return LayoutDashboard;
  if (label.includes('assinatura')) return CreditCard;
  if (label.includes('plano')) return Layers3;
  if (label.includes('arena')) return Building2;
  if (label.includes('cliente')) return Users;
  if (label.includes('usuário')) return UserRoundCog;
  if (label.includes('receber')) return HandCoins;
  if (
    label.includes('permiss') ||
    label.includes('perfi')
  ) {
    return ShieldCheck;
  }

  if (label.includes('auditoria')) return ClipboardList;
  if (label.includes('configura')) return Settings;
  if (label.includes('caixa')) return Wallet;
  if (label.includes('pagar')) return Receipt;
  if (item.id === 'sales') return ShoppingBag;
  if (item.id === 'products') return Package;
  if (item.id === 'associations') return Users;

  return LayoutDashboard;
}

export default function Sidebar({
  title,
  subtitle,
  menuItems = [],
  menuGroups,
  activePage,
  menuOpen,
  onNavigate,
  onClose,
  onLogout,
}) {
  // Sem grupos definidos (painel da plataforma), mantém a lista única.
  const groups = menuGroups
    ? menuGroups
        .map(({ label, ids }) => ({
          label,
          items: ids
            .map((id) => menuItems.find((item) => item.id === id))
            .filter(Boolean),
        }))
        .filter((group) => group.items.length)
    : [{ label: 'Menu principal', items: menuItems }];

  function renderItem(item) {
    const Icon = getMenuIcon(item);
    const active = activePage === item.id;

    return (
      <button
        key={item.id}
        type="button"
        className={`sidebar-item ${
          active ? 'active' : ''
        }`}
        title={item.label}
        aria-label={item.label}
        aria-current={
          active ? 'page' : undefined
        }
        disabled={item.disabled}
        onClick={() => onNavigate(item.id)}
      >
        <Icon
          size={19}
          strokeWidth={1.8}
          className="navigation-icon"
          aria-hidden="true"
        />

        <span className="navigation-label">
          {item.label}
        </span>

        {active && (
          <ChevronRight
            size={14}
            className="navigation-indicator"
            aria-hidden="true"
          />
        )}
      </button>
    );
  }

  return (
    <aside
      id="dashboard-sidebar"
      className={`dashboard-sidebar ${
        menuOpen ? 'sidebar-open' : ''
      }`}
    >
      <div className="sidebar-brand">
        <BrandLogo />

        <button
          type="button"
          className="sidebar-mobile-close"
          aria-label="Fechar menu"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>

      <div className="sidebar-context">
        <div className="context-icon">
          <Building2 size={19} strokeWidth={1.8} />
        </div>

        <div className="context-copy">
          <span>AMBIENTE</span>
          <strong>{title}</strong>

          {subtitle && (
            <small>{subtitle}</small>
          )}
        </div>
      </div>

      <nav
        className="sidebar-navigation"
        aria-label="Menu principal"
      >
        {groups.map((group) => (
          <div
            className="sidebar-group"
            role="group"
            aria-label={group.label || 'Início'}
            key={group.label || 'inicio'}
          >
            {group.label && (
              <span className="sidebar-label">{group.label}</span>
            )}

            {group.items.map(renderItem)}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <button
          type="button"
          className="sidebar-logout"
          title="Sair do sistema"
          aria-label="Sair do sistema"
          onClick={onLogout}
        >
          <LogOut size={18} strokeWidth={1.8} />
          <span>Sair do sistema</span>
        </button>

        <small>Alla Arena</small>
      </div>
    </aside>
  );
}
