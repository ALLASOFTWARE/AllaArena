import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { clientPath } from '../routes/paths.js';

import Modal from '../components/Modal.jsx';
import { Plus, Search, MoreHorizontal, UserRound } from 'lucide-react';
import clienteService from '../services/clienteService.js';

import CampoInput from '../components/CampoInput.jsx';
import CampoTextarea from '../components/CampoTextarea.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const initialForm = {
  name: '',
  phone: '',
  cpf: '',
  birthDate: '',
  notes: '',
  creditLimit: '',
};

function ClienteForm({
  title,
  values,
  onChange,
  onSubmit,
  onCancel,
  loading,
  editing = false,
}) {
  function updateField(event) {
    const { name, value } = event.target;

    onChange((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  return (
    <form onSubmit={onSubmit}>
      <h2>{title}</h2>

      <CampoInput
        label="Nome"
        name="name"
        value={values.name}
        onChange={updateField}
        required
        maxLength={200}
      />

      <CampoInput
        label="Telefone (opcional)"
        name="phone"
        type="tel"
        value={values.phone}
        onChange={updateField}
      />

      <CampoInput
        label="CPF (opcional)"
        name="cpf"
        value={values.cpf}
        onChange={updateField}
      />

      <CampoInput
        label="Data de nascimento (opcional)"
        name="birthDate"
        type="date"
        value={values.birthDate}
        onChange={updateField}
      />

      <CampoInput
        label="Limite de fiado em reais (opcional)"
        name="creditLimit"
        inputMode="decimal"
        placeholder="Ex.: 50.00"
        value={values.creditLimit}
        onChange={updateField}
      />

      <CampoTextarea
        label="Observações (opcional)"
        name="notes"
        value={values.notes}
        onChange={updateField}
        maxLength={4000}
        rows={3}
      />

      <button type="submit" disabled={loading}>
        {loading
          ? 'Salvando...'
          : editing
            ? 'Salvar alterações'
            : 'Salvar cliente'}
      </button>

      {onCancel && (
        <button
          type="button"
          className="secondary"
          disabled={loading}
          onClick={onCancel}
        >
          Cancelar
        </button>
      )}
    </form>
  );
}

export default function Clientes({ user, csrf }) {
  // Permissões

  const canRead = user.permissions.includes('clients.read');
  const canWrite = user.permissions.includes('clients.write');

  // Listagem

  const [clients, setClients] = useState([]);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  // Cadastro e edição

  const [form, setForm] = useState({ ...initialForm });
  const [creating, setCreating] = useState(false);
  const [details, setDetails] = useState(null);
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({ ...initialForm });

  // Controle da interface

  const [loading, setLoading] = useState(canRead);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  // Carregar clientes

  async function loadClients(
    targetPage = page,
    term = appliedSearch
  ) {
    if (!canRead) return;

    setLoading(true);

    try {
      const result = await clienteService.list(
        targetPage,
        term
      );

      setClients(result.clients);
      setPage(result.page);
      setHasMore(result.hasMore);
      setAppliedSearch(term);
    } catch {
      setMessage('Não foi possível carregar os clientes.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (canRead) {
      loadClients(1, '');
    }
  }, [user.id, user.arena.id, canRead]);

  // Buscar clientes

  function handleSearch(event) {
    event.preventDefault();

    setMessage('');
    loadClients(1, search);
  }

  // Cadastrar cliente

  async function add(event) {
    event.preventDefault();

    if (!canWrite || saving) return;

    setSaving(true);
    setMessage('');

    try {
      const response = await clienteService.create(
        form,
        csrf
      );

      setForm({ ...initialForm });
      setCreating(false);

      setMessage(
        response.possibleDuplicate
          ? 'Cliente salvo. Há outro cliente com este telefone.'
          : 'Cliente salvo.'
      );

      await loadClients();
    } catch {
      setMessage('Não foi possível salvar o cliente.');
    } finally {
      setSaving(false);
    }
  }

  // Ativar ou inativar cliente

  async function toggle(client) {
    if (!canWrite || saving) return;

    setSaving(true);
    setMessage('');

    try {
      await clienteService.changeStatus(
        client.id,
        !client.active,
        csrf
      );

      setMessage(
        client.active
          ? 'Cliente inativado.'
          : 'Cliente ativado.'
      );

      await loadClients();
    } catch {
      setMessage(
        'Não foi possível alterar a situação do cliente.'
      );
    } finally {
      setSaving(false);
    }
  }

  // Iniciar edição

  function startEditingClient(client) {
    if (!canWrite) return;

    setEditing(client.id);

    setEditForm({
      name: client.name,
      phone: client.phone || '',
      cpf: client.cpf || '',
      birthDate: client.birthDate?.slice(0, 10) || '',
      notes: client.notes || '',
      creditLimit: client.creditLimit ?? '',
    });

    setMessage('');
  }

  // Cancelar edição

  function cancelEditing() {
    setEditing(null);
    setEditForm({ ...initialForm });
  }

  // Salvar edição

  async function saveEdit(event) {
    event.preventDefault();

    if (!canWrite || !editing || saving) return;

    setSaving(true);
    setMessage('');

    try {
      await clienteService.update(
        editing,
        editForm,
        csrf
      );

      cancelEditing();

      setMessage('Cliente atualizado.');

      await loadClients();
    } catch {
      setMessage(
        'Não foi possível atualizar o cliente. Confira os dados.'
      );
    } finally {
      setSaving(false);
    }
  }

  if (!canRead && !canWrite) {
    return (
      <section>
        <h2>Acesso negado</h2>
        <p>
          Você não possui permissão para acessar os clientes.
        </p>
      </section>
    );
  }

  return (
    <>
      <div className="directory-page">
        {canWrite && <button className="directory-primary" type="button" onClick={() => { setMessage(''); setCreating(true); }}><Plus size={18}/> Novo cliente</button>}
        {canRead && <>
          <form className="directory-filter" onSubmit={handleSearch}>
            <div className="directory-search"><Search size={18} className="directory-search-icon"/><input aria-label="Buscar por nome, telefone ou CPF" placeholder="Buscar por nome, telefone ou CPF" value={search} maxLength={100} onChange={event => setSearch(event.target.value)}/><button type="submit" className="directory-inline-search" aria-label="Buscar clientes" disabled={loading || saving}><Search size={19}/></button></div>
            <button type="submit" disabled={loading || saving}>Buscar</button>
          </form>
          <section className="directory-list" aria-label="Lista de clientes">
            <div className="directory-list-heading"><div><h2>Clientes cadastrados</h2><p>Consulte e gerencie os cadastros da arena.</p></div><UserRound size={20}/></div>
            {loading ? <p className="directory-empty">Carregando clientes...</p> : clients.length === 0 ? <div className="directory-empty"><UserRound size={24}/><strong>Nenhum cliente encontrado</strong><span>Experimente outra busca ou cadastre um cliente.</span></div> : <>
              <div className="directory-columns"><span>Cliente</span><span>Telefone</span><span>Situação</span><span>Ações</span></div>
              <ul className="directory-rows">{clients.map(client => <li key={client.id} className="directory-row">
                <div className="directory-person"><span className="directory-avatar"><UserRound size={19}/></span><div><Link className="directory-client-link" to={clientPath(client.id)}>{client.name}</Link><small>{client.cpf ? 'CPF cadastrado' : 'CPF não informado'}</small></div></div>
                <span className="directory-meta" data-label="Telefone">{client.phone || 'Não informado'}</span>
                <div className="directory-status"><StatusBadge status={client.active}/></div>
                <details className="directory-menu"><summary aria-label={`Ações para ${client.name}`}><MoreHorizontal size={20}/></summary><div>
                  <Link className="directory-client-menu-link" to={clientPath(client.id)}>Ver ficha</Link>
                  <button type="button" onClick={event => { event.currentTarget.closest('details').open = false; setDetails(client); }}>Dados cadastrais</button>
                  {canWrite && <><button type="button" disabled={saving} onClick={event => { event.currentTarget.closest('details').open = false; startEditingClient(client); }}>Editar</button><button type="button" disabled={saving} onClick={event => { event.currentTarget.closest('details').open = false; toggle(client); }}>{client.active ? 'Inativar' : 'Ativar'}</button></>}
                </div></details>
              </li>)}</ul>
            </>}
            <PaginacaoLista page={page} hasMore={hasMore} loading={loading || saving} onPageChange={targetPage => loadClients(targetPage)}/>
          </section>
        </>}
      </div>

      {/* Edição de clientes */}

      {canWrite && editing && (
        <Modal title="Editar cliente" busy={saving} onClose={cancelEditing}>
        {message && <p role="status">{message}</p>}
        <ClienteForm
          title="Editar cliente"
          values={editForm}
          onChange={setEditForm}
          onSubmit={saveEdit}
          onCancel={cancelEditing}
          loading={saving}
          editing
        />
        </Modal>
      )}

      {/* Cadastro de clientes */}

      {canWrite && creating && (
        <Modal title="Cadastrar cliente" busy={saving} onClose={() => setCreating(false)}>
        {message && <p role="status">{message}</p>}
        <ClienteForm
          title="Cadastrar cliente"
          values={form}
          onChange={setForm}
          onSubmit={add}
          loading={saving}
          onCancel={() => setCreating(false)}
        />
        </Modal>
      )}
      {details && <Modal title="Detalhes do cliente" onClose={() => setDetails(null)}><dl className="shared-details">{[['Nome', details.name], ['Telefone', details.phone || '—'], ['CPF', details.cpf || '—'], ['Nascimento', details.birthDate ? details.birthDate.slice(0, 10).split('-').reverse().join('/') : '—'], ['Observações', details.notes || '—']].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></Modal>}
      <p role="status">{message}</p>
    </>
  );
}