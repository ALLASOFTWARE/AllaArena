
import React, { useEffect, useState } from 'react';

import Sidebar from '../components/Sidebar.jsx';
import Header from '../components/Header.jsx';
import MobileTabbar from '../components/MobileTabbar.jsx';

export default function DashboardLayout({
  title,
  subtitle,
  userName,
  menuItems = [],
  menuGroups,
  quickLabels,
  activePage,
  onNavigate,
  onLogout,
  children,
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  const [collapsed, setCollapsed] = useState(
    () =>
      localStorage.getItem(
        'alla-sidebar-collapsed'
      ) === 'true'
  );

  const currentPage = menuItems.find(
    (item) => item.id === activePage
  );

  function handleNavigation(page) {
    onNavigate(page);
    setMenuOpen(false);
  }

  function toggleSidebar() {
    const next = !collapsed;

    setCollapsed(next);

    localStorage.setItem(
      'alla-sidebar-collapsed',
      String(next)
    );
  }

  useEffect(() => {
    if (!menuOpen) return;

    function handleEscape(event) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    }

    window.addEventListener(
      'keydown',
      handleEscape
    );

    return () => {
      window.removeEventListener(
        'keydown',
        handleEscape
      );
    };
  }, [menuOpen]);

  return (
    <div
      className={`dashboard-layout ${
        collapsed ? 'sidebar-collapsed' : ''
      } ${quickLabels ? 'has-tabbar' : ''}`}
    >
      {menuOpen && (
        <button
          type="button"
          className="sidebar-overlay"
          aria-label="Fechar menu"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <Sidebar
        title={title}
        subtitle={subtitle}
        menuItems={menuItems}
        menuGroups={menuGroups}
        activePage={activePage}
        menuOpen={menuOpen}
        onNavigate={handleNavigation}
        onClose={() => setMenuOpen(false)}
        onLogout={onLogout}
      />

      <div className="dashboard-body">
        <Header
          title={title}
          userName={userName}
          currentPage={currentPage}
          collapsed={collapsed}
          menuOpen={menuOpen}
          onToggleSidebar={toggleSidebar}
          onToggleMobileMenu={() =>
            setMenuOpen((current) => !current)
          }
        />

        <div className="dashboard-content">
          <div className="page-heading">
            <h1>
              {currentPage?.label || 'Visão geral'}
            </h1>

            {currentPage?.description && (
              <p>{currentPage.description}</p>
            )}
          </div>

          {children}
        </div>
      </div>

      {quickLabels && (
        <MobileTabbar
          menuItems={menuItems}
          labels={quickLabels}
          activePage={activePage}
          menuOpen={menuOpen}
          onNavigate={handleNavigation}
          onOpenMenu={() => setMenuOpen(true)}
        />
      )}
    </div>
  );
}
