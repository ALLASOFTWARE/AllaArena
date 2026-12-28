import React, { useEffect, useState } from 'react';

import arenaService from '../services/arenaService.js';
import { hasPermission, roleLabel } from '../utils/permissoes.js';

import DayUsePreco from '../components/comandas/DayUsePreco.jsx';
import AlterarNomeArena from '../components/configuracoes/AlterarNomeArena.jsx';
import AlterarSenha from '../components/configuracoes/AlterarSenha.jsx';
import LinhaConfiguracao from '../components/configuracoes/LinhaConfiguracao.jsx';

import '../components/financeiro/financeiro.css';
import './Arena.css';

export default function Arena({ user, csrf, onArenaUpdated, onSessionEnded }) {
  const canRead = hasPermission(user, 'arena.read');
  const canEdit = hasPermission(user, 'arena.edit');

  const [slug, setSlug] = useState(user.arena.slug ?? '');
  const [dialog, setDialog] = useState(null);
  const [saved, setSaved] = useState('');

  // O identificador só completa a tela; sem ele, a linha não aparece.
  useEffect(() => {
    if (!canRead) return undefined;
    let active = true;
    arenaService.get()
      .then(({ arena }) => { if (active) setSlug(arena.slug); })
      .catch(() => {});
    return () => { active = false; };
  }, [canRead]);

  function open(name) {
    setSaved('');
    setDialog(name);
  }

  return (
    <div className="settings-page">
      {saved && <p className="financial-feedback success" role="status">{saved}</p>}

      <div className="settings-block" role="group" aria-label="Arena">
        <h2>Arena</h2>
        <dl>
          <LinhaConfiguracao
            label="Nome" value={user.arena.name}
            action={canEdit && <button type="button" className="secondary" aria-label="Alterar nome da arena" onClick={() => open('name')}>Alterar</button>}
          />
          {slug && <LinhaConfiguracao label="Identificador da arena" value={slug} help="Usado por toda a equipe para entrar no sistema." />}
        </dl>
      </div>

      {canEdit && hasPermission(user, 'sales.read') && <DayUsePreco csrf={csrf} />}

      <div className="settings-block" role="group" aria-label="Minha conta">
        <h2>Minha conta</h2>
        <dl>
          <LinhaConfiguracao label="Usuário" value={user.name} help={roleLabel[user.role] || user.role} />
          <LinhaConfiguracao
            label="Senha" value="••••••••"
            action={<button type="button" className="secondary" aria-label="Alterar senha" onClick={() => open('password')}>Alterar</button>}
          />
        </dl>
      </div>

      {dialog === 'name' && (
        <AlterarNomeArena
          csrf={csrf}
          currentName={user.arena.name}
          onClose={() => setDialog(null)}
          onSaved={arena => {
            onArenaUpdated(arena);
            setDialog(null);
            setSaved('Nome da arena salvo.');
          }}
        />
      )}
      {dialog === 'password' && <AlterarSenha csrf={csrf} onClose={() => setDialog(null)} onSessionEnded={onSessionEnded} />}
    </div>
  );
}
