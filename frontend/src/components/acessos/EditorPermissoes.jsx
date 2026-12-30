import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

import './acessos.css';
import { missingMenuPermission, permissionGroups, permissionLabel } from '../../utils/permissoes.js';

// Permissões separadas por área do sistema. No celular, uma área aberta por vez.
// canChange(key) diz se quem está usando pode mudar a permissão; note(key) é um aviso curto.
export default function EditorPermissoes({ selected, onChange, readOnly = false, canChange = () => true, note = () => '' }) {
  const [openGroup, setOpenGroup] = useState(null);

  function toggle(keys, allowed) {
    const next = new Set(selected);
    for (const key of keys) {
      if (allowed) next.add(key);
      else next.delete(key);
    }
    onChange(next);
  }

  return (
    <div className="access-groups">
      {permissionGroups.map(group => {
        const count = group.permissions.filter(key => selected.has(key)).length;
        const summary = `${count} de ${group.permissions.length}`;
        const open = openGroup === group.label;
        const changeable = group.permissions.filter(canChange);
        const all = changeable.length > 0 && changeable.every(key => selected.has(key));

        return (
          <div className={open ? 'access-group open' : 'access-group'} role="group" aria-label={group.label} key={group.label}>
            <div className="access-group-head">
              <h3>{group.label}</h3>
              <span>{summary}</span>
              <button
                type="button"
                className="access-group-toggle"
                aria-expanded={open}
                aria-label={`${group.label}, ${summary} liberadas`}
                onClick={() => setOpenGroup(open ? null : group.label)}
              >
                <ChevronDown size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="access-group-body">
              <ul>
                {group.permissions.map(key => {
                  const warning = note(key);
                  return (
                    <li key={key}>
                      <label>
                        <input
                          type="checkbox"
                          checked={selected.has(key)}
                          disabled={readOnly || !canChange(key)}
                          onChange={event => toggle([key], event.target.checked)}
                        />
                        <span>{permissionLabel[key]}{warning && <small>{warning}</small>}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {group.note && <p className="access-note">{group.note}</p>}
              {missingMenuPermission(group, selected) && (
                <p className="access-warning">
                  Sem “{permissionLabel[group.menu[0]]}”, esta área não aparece no menu.
                </p>
              )}
              {!readOnly && changeable.length > 2 && (
                <button type="button" className="access-all" aria-label={`${all ? 'Desmarcar' : 'Marcar'} tudo em ${group.label}`} onClick={() => toggle(changeable, !all)}>
                  {all ? 'Desmarcar tudo' : 'Marcar tudo'}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
