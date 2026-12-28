import React, { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';

import usuarioService from '../services/usuarioService.js';
import { permissionLabel, roleLabel, sortRoles } from '../utils/permissoes.js';

import ListaCadastros, { Abas } from '../components/cadastros/ListaCadastros.jsx';
import PerfilAcesso from '../components/acessos/PerfilAcesso.jsx';
import PessoaAcesso from '../components/acessos/PessoaAcesso.jsx';
import { accessError } from '../components/acessos/TelaAcesso.jsx';

const tabs = [{ value: 'roles', label: 'Perfis' }, { value: 'people', label: 'Pessoas' }];
const permissionTotal = Object.keys(permissionLabel).length;
const searchable = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

async function loadAccess() {
  const users = [];
  let page = 1;
  let hasMore = true;
  while (hasMore) {
    const result = await usuarioService.list(page, '');
    users.push(...result.users);
    hasMore = result.hasMore;
    page += 1;
  }
  const { roles } = await usuarioService.listRoles();
  return { users, roles: sortRoles(roles) };
}

// O acesso a esta tela (users.read e users.manage) é conferido em ArenaPanel.
export default function Permissoes({ user, csrf }) {
  const [tab, setTab] = useState('roles');
  const [data, setData] = useState({ users: [], roles: [] });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [opened, setOpened] = useState(null);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    loadAccess()
      .then(result => { if (active) setData(result); })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);

  const reload = () => setRevision(previous => previous + 1);
  const members = useMemo(() => {
    const count = {};
    for (const { role } of data.users) count[role?.id] = (count[role?.id] ?? 0) + 1;
    return count;
  }, [data.users]);

  function open(kind, id) {
    setFeedback(null);
    setOpened({ kind, id });
    window.scrollTo(0, 0);
  }

  async function addStockRole() {
    if (creating) return;
    setCreating(true);
    setFeedback(null);
    try {
      await usuarioService.createStockRole(csrf);
      setFeedback({ type: 'success', text: 'Perfil Estoque criado, ainda sem permissões. Abra o perfil para liberar o que for preciso.' });
      reload();
    } catch (error) {
      setFeedback({ type: 'error', text: accessError(error) });
    } finally {
      setCreating(false);
    }
  }

  const role = opened?.kind === 'role' && data.roles.find(item => item.id === opened.id);
  if (role) {
    return (
      <PerfilAcesso
        key={role.id} user={user} csrf={csrf} role={role} memberCount={members[role.id] ?? 0}
        onBack={() => setOpened(null)} onSaved={reload}
      />
    );
  }

  const person = opened?.kind === 'person' && data.users.find(item => item.id === opened.id);
  if (person) {
    return (
      <PessoaAcesso
        key={person.id} user={user} csrf={csrf} person={person} roles={data.roles}
        onBack={() => setOpened(null)} onSaved={reload}
      />
    );
  }

  const term = searchable(search.trim());
  const people = term
    ? data.users.filter(item => searchable(`${item.name} ${item.email ?? ''}`).includes(term))
    : data.users;
  const canAddStock = !loading && !failed && ['OWNER', 'ADMIN'].includes(user.role) &&
    !data.roles.some(item => item.kind === 'STOCK');
  const list = {
    loading, error: failed ? 'Verifique a conexão.' : '', onRetry: reload, page: 1, hasMore: false,
  };

  return (
    <div className="record-page">
      <div className="bill-toolbar">
        <Abas label="Perfis e permissões" tabs={tabs} value={tab} onChange={value => { setTab(value); setFeedback(null); }} />
        {tab === 'roles' && canAddStock && (
          <div className="bill-toolbar-actions">
            <button type="button" className="secondary" disabled={creating} onClick={addStockRole}>{creating ? 'Criando...' : 'Criar perfil Estoque'}</button>
          </div>
        )}
      </div>

      {feedback && <p className={`financial-feedback ${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.text}</p>}

      {tab === 'roles' ? (
        <ListaCadastros
          {...list}
          label="Perfis de acesso"
          items={data.roles}
          emptyTitle="Nenhum perfil cadastrado"
          emptyText="Os perfis da arena aparecem aqui."
          onOpen={item => open('role', item.id)}
          describe={item => {
            const count = members[item.id] ?? 0;
            return {
              title: roleLabel[item.kind] || item.kind,
              subtitle: count === 0 ? 'Ninguém com este perfil' : count === 1 ? '1 pessoa' : `${count} pessoas`,
              badge: item.kind === user.role ? { label: 'Seu perfil' } : null,
              value: `${item.permissions.length} de ${permissionTotal}`,
              note: 'permissões',
            };
          }}
        />
      ) : (
        <>
          {data.users.length > 6 && (
            <div className="bill-search">
              <div className="bill-search-field">
                <input aria-label="Buscar por nome ou e-mail" placeholder="Buscar por nome ou e-mail" value={search} maxLength={100} onChange={event => setSearch(event.target.value)} />
                {search
                  ? <button type="button" aria-label="Limpar busca" onClick={() => setSearch('')}><X size={18} /></button>
                  : <span className="access-search-icon"><Search size={18} aria-hidden="true" /></span>}
              </div>
            </div>
          )}
          <ListaCadastros
            {...list}
            label="Pessoas"
            items={people}
            emptyTitle="Ninguém encontrado"
            emptyText="Confira a busca. Novos usuários são cadastrados em Usuários."
            onOpen={item => open('person', item.id)}
            describe={item => ({
              title: `${item.name}${item.id === user.id ? ' (você)' : ''}`,
              subtitle: item.email || 'Sem e-mail',
              badge: item.active ? null : { label: 'Inativo' },
              value: roleLabel[item.role?.kind] || item.role?.kind,
            })}
          />
        </>
      )}
    </div>
  );
}
