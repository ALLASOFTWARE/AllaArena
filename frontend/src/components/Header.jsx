
import React from 'react';

import {
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
} from 'lucide-react';

export default function Header({
  title,
  userName,
  currentPage,
  collapsed,
  menuOpen,
  onToggleSidebar,
  onToggleMobileMenu,
}) {
  const initials = (userName || 'Usuário')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((name) => name.charAt(0))
    .join('')
    .toUpperCase();

  return (
    <header className="dashboard-header">
      <div className="header-left">
        <button
          type="button"
          className="desktop-sidebar-toggle"
          aria-label={
            collapsed
              ? 'Expandir menu lateral'
              : 'Recolher menu lateral'
          }
          title={
            collapsed
              ? 'Expandir menu'
              : 'Recolher menu'
          }
          aria-expanded={!collapsed}
          aria-controls="dashboard-sidebar"
          onClick={onToggleSidebar}
        >
          {collapsed ? (
            <PanelLeftOpen size={21} />
          ) : (
            <PanelLeftClose size={21} />
          )}
        </button>

        <button
          type="button"
          className="mobile-menu-button"
          aria-label="Abrir menu"
          aria-expanded={menuOpen}
          aria-controls="dashboard-sidebar"
          onClick={onToggleMobileMenu}
        >
          <Menu size={24} />
        </button>

        <div className="header-breadcrumb">
          <span>{title}</span>

          <ChevronRight
            size={14}
            className="breadcrumb-divider"
          />

          <strong>
            {currentPage?.label || 'Visão geral'}
          </strong>
        </div>
      </div>

      <div className="header-user">
        <div className="user-information">
          <strong>
            {userName || 'Usuário'}
          </strong>

          <small>Minha conta</small>
        </div>

        <div className="user-avatar">
          {initials}
        </div>
      </div>
    </header>
  );
}
