
import React from 'react';

export default function Dashboard({
  user,
  menuItems = [],
  onNavigate,
}) {
  return (
    <section>
      <h2>Olá, {user.name}!</h2>

      <p>
        Bem-vindo ao Alla Arena.
        Gerencie sua arena em um único lugar.
      </p>

      <h3>Acesso rápido</h3>

      {menuItems
        .filter((item) => item.id !== 'overview')
        .map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
          >
            {item.label}
          </button>
        ))}
    </section>
  );
}
