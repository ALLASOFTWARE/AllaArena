
import React from 'react';

export default function PlataformaDashboard({
  user,
  menuItems = [],
  onNavigate,
}) {
  return (
    <section>
      <h2>Olá, {user.name}!</h2>

      <p>
        Bem-vindo à administração da plataforma
        Alla Arena.
      </p>

      <h3>Acesso rápido</h3>

      {menuItems
        .filter((item) => item.id !== 'overview')
        .map((item) => (
          <button
            key={item.id}
            type="button"
            className="secondary"
            onClick={() => onNavigate(item.id)}
          >
            {item.label}
          </button>
        ))}
    </section>
  );
}
