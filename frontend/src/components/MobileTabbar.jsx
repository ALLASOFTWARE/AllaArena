import React from 'react';
import { Menu } from 'lucide-react';

import { getMenuIcon } from './Sidebar.jsx';

const MAX_SHORTCUTS = 4;

// Atalhos fixos no rodapé. Mostra somente itens que o usuário já pode acessar.
export default function MobileTabbar({
  menuItems,
  labels,
  activePage,
  menuOpen,
  onNavigate,
  onOpenMenu,
}) {
  const shortcuts = Object.keys(labels)
    .map((id) => menuItems.find((item) => item.id === id))
    .filter(Boolean)
    .slice(0, MAX_SHORTCUTS);

  const activeInBar = shortcuts.some((item) => item.id === activePage);

  return (
    <nav className="mobile-tabbar" aria-label="Atalhos">
      {shortcuts.map((item) => {
        const Icon = getMenuIcon(item);

        return (
          <button
            type="button"
            key={item.id}
            aria-current={activePage === item.id ? 'page' : undefined}
            onClick={() => onNavigate(item.id)}
          >
            <Icon size={21} strokeWidth={1.9} aria-hidden="true" />
            {labels[item.id]}
          </button>
        );
      })}

      <button
        type="button"
        aria-current={activeInBar ? undefined : 'page'}
        aria-expanded={menuOpen}
        aria-controls="dashboard-sidebar"
        onClick={onOpenMenu}
      >
        <Menu size={21} strokeWidth={1.9} aria-hidden="true" />
        Mais
      </button>
    </nav>
  );
}
