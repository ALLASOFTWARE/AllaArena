
import React, { useEffect, useState } from 'react';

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

      {editing && (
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
      {/* Listagem de clientes */}

      {canRead && (
        <section>
          <h2>Clientes</h2>

          <form onSubmit={handleSearch}>
            <CampoInput
              label="Buscar por nome, telefone ou CPF"
              placeholder="Pesquisar cliente..."
              value={search}
              maxLength={100}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />

            <button
              type="submit"
              disabled={loading || saving}
            >
              Buscar
            </button>
          </form>

          {loading ? (
            <p>Carregando clientes...</p>
          ) : clients.length === 0 ? (
            <p>Nenhum cliente encontrado.</p>
          ) : (
            <ul>
              {clients.map((client) => (
                <li key={client.id}>
                  <strong>{client.name}</strong>

                  {' — '}

                  <StatusBadge status={client.active} />

                  {canWrite && (
                    <>
                      <button
                        type="button"
                        className="secondary"
                        disabled={saving}
                        onClick={() => toggle(client)}
                      >
                        {client.active
                          ? 'Inativar'
                          : 'Ativar'}
                      </button>

                      <button
                        type="button"
                        className="secondary"
                        disabled={saving}
                        onClick={() =>
                          startEditingClient(client)
                        }
                      >
                        Editar
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          <PaginacaoLista
            page={page}
            hasMore={hasMore}
            loading={loading || saving}
            onPageChange={(targetPage) =>
              loadClients(targetPage)
            }
          />
        </section>
      )}

      {/* Edição de clientes */}

      {canWrite && editing && (
        <ClienteForm
          title="Editar cliente"
          values={editForm}
          onChange={setEditForm}
          onSubmit={saveEdit}
          onCancel={cancelEditing}
          loading={saving}
          editing
        />
      )}

      {/* Cadastro de clientes */}

      {canWrite && (
        <ClienteForm
          title="Cadastrar cliente"
          values={form}
          onChange={setForm}
          onSubmit={add}
          loading={saving}
        />
      )}

      <p role="status">{message}</p>
    </>
  );
}
