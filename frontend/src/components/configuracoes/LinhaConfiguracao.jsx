import React from 'react';

// Uma configuração por linha: nome, valor atual e a ação, quando existe.
export default function LinhaConfiguracao({ label, value, help, action }) {
  return (
    <div className="setting-row">
      <div>
        <dt>{label}</dt>
        <dd>{value}{help && <small>{help}</small>}</dd>
      </div>
      {action}
    </div>
  );
}
