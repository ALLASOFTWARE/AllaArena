import Modal from '../components/Modal.jsx';

import React, { useEffect, useState } from 'react';

import plataformaService from '../services/plataformaService.js';

import CampoInput from '../components/CampoInput.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const initialForm = {
  name: '',
  slug: '',
  ownerName: '',
  ownerEmail: '',
  ownerPassword: '',
};

export default function PlataformaArenas({ csrf }) {
  // Listagem

  const [creating, setCreating] = useState(false);
  const [arenas, setArenas] = useState([]);

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  // Cadastro

  const [form, setForm] = useState({
    ...initialForm,
  });

  // Controle da interface

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [listMessage, setListMessage] = useState('');
  const [formMessage, setFormMessage] = useState('');

  // Carregar arenas

  async function loadArenas(
    targetPage = page,
    term = appliedSearch
  ) {
    setLoading(true);
    setListMessage('');

    try {
      const result =
        await plataformaService.listArenas(
          targetPage,
          term
        );

      setArenas(result.arenas);
      setPage(result.page);
      setHasMore(result.hasMore);
      setAppliedSearch(term);
    } catch {
      setListMessage(
        'Não foi possível carregar as arenas.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadArenas(1, '');
  }, []);

  // Busca

  function handleSearch(event) {
    event.preventDefault();

    if (loading || saving) return;

    loadArenas(1, search.trim());
  }

  // Atualizar campos

  function updateField(field, value) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  // Cadastrar arena

  async function createArena(event) {
    event.preventDefault();

    if (saving || loading) return;

    setFormMessage('');

    const data = {
      name: form.name.trim(),
      slug: form.slug.trim(),
      ownerName: form.ownerName.trim(),
      ownerEmail: form.ownerEmail.trim(),
      ownerPassword: form.ownerPassword,
    };

    if (
      !data.name ||
      !data.slug ||
      !data.ownerName ||
      !data.ownerEmail
    ) {
      setFormMessage(
        'Preencha todos os campos obrigatórios.'
      );

      return;
    }

    if (data.ownerPassword.length < 12) {
      setFormMessage(
        'A senha deve possuir pelo menos 12 caracteres.'
      );

      return;
    }

    setSaving(true);

    try {
      await plataformaService.createArena(
        data,
        csrf
      );

      setForm({ ...initialForm });
      setCreating(false);
      setSearch('');

      setFormMessage(
        'Arena cadastrada com sucesso.'
      );

      await loadArenas(1, '');
    } catch (error) {
      if (error.status === 409) {
        setFormMessage(
          'Conflito de cadastro. Verifique os dados informados.'
        );
      } else {
        setFormMessage(
          'Não foi possível cadastrar a arena.'
        );
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {/* Listagem de arenas */}

      <section>
        <h2>Arenas cadastradas</h2>

        <p>
          Consulte as arenas registradas na
          plataforma Alla Arena.
        </p>

        <form onSubmit={handleSearch}>
          <CampoInput
            label="Buscar arena"
            placeholder="Informe o nome da arena"
            maxLength={100}
            value={search}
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
          <p>Carregando arenas...</p>
        ) : listMessage ? (
          <p role="status">{listMessage}</p>
        ) : arenas.length === 0 ? (
          <p>Nenhuma arena encontrada.</p>
        ) : (
          <ul>
            {arenas.map((arena) => (
              <li key={arena.id}>
                <strong>{arena.name}</strong>

                {' — '}

                <StatusBadge
                  status={arena.active}
                  label={
                    arena.active
                      ? 'Ativa'
                      : 'Inativa'
                  }
                />

                {arena.slug && (
                  <p>
                    Identificador: {arena.slug}
                  </p>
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
            loadArenas(targetPage)
          }
        />
      </section>

      {/* Cadastro de arena */}

      <button type="button" onClick={() => { setFormMessage(''); setCreating(true); }}>+ Nova arena</button>
      {creating && <Modal title="Cadastrar arena" busy={saving} onClose={() => setCreating(false)}>
      <form onSubmit={createArena}>
        <h2>Cadastrar arena</h2>

        <p>
          Cadastre uma nova arena e configure
          o acesso inicial do proprietário.
        </p>

        <fieldset disabled={saving}>
          <legend>Dados da arena</legend>

          <CampoInput
            label="Nome da arena"
            placeholder="Ex.: Arena Esportiva"
            value={form.name}
            required
            maxLength={200}
            onChange={(event) =>
              updateField(
                'name',
                event.target.value
              )
            }
          />

          <CampoInput
            label="Identificador da arena"
            placeholder="Ex.: arena-esportiva"
            value={form.slug}
            required
            autoComplete="off"
            onChange={(event) =>
              updateField(
                'slug',
                event.target.value
              )
            }
          />

          <p>
            O identificador será utilizado
            no acesso operacional da arena.
          </p>
        </fieldset>

        <fieldset disabled={saving}>
          <legend>Dados do proprietário</legend>

          <CampoInput
            label="Nome do proprietário"
            value={form.ownerName}
            required
            onChange={(event) =>
              updateField(
                'ownerName',
                event.target.value
              )
            }
          />

          <CampoInput
            label="E-mail do proprietário"
            type="email"
            value={form.ownerEmail}
            required
            autoComplete="off"
            onChange={(event) =>
              updateField(
                'ownerEmail',
                event.target.value
              )
            }
          />

          <CampoInput
            label="Senha inicial do proprietário"
            type="password"
            value={form.ownerPassword}
            required
            minLength={12}
            autoComplete="new-password"
            onChange={(event) =>
              updateField(
                'ownerPassword',
                event.target.value
              )
            }
          />

          <p>
            A senha deve possuir pelo menos
            12 caracteres.
          </p>
        </fieldset>

        <button
          type="submit"
          disabled={saving || loading}
        >
          {saving
            ? 'Cadastrando...'
            : 'Cadastrar arena'}
        </button>

        <p role="status">{formMessage}</p>
      </form>
      </Modal>}

    </>
  );
}
