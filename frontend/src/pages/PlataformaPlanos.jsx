import Modal from '../components/Modal.jsx';

import React, { useEffect, useState } from 'react';

import plataformaService from '../services/plataformaService.js';

import CampoInput from '../components/CampoInput.jsx';
import CampoSelect from '../components/CampoSelect.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';

const initialForm = {
  name: '',
  amount: '',
  userLimit: '1',
  courtLimit: '0',
  trialDays: '0',
  toleranceDays: '0',
};

function formatCurrency(value) {
  return Number(value).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export default function PlataformaPlanos({ csrf }) {
  // Listagem

  const [formMode, setFormMode] = useState(null);
  const [plans, setPlans] = useState([]);

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  // Cadastro e versionamento

  const [form, setForm] = useState({
    ...initialForm,
  });

  const [selectedPlan, setSelectedPlan] = useState('');
  const [editName, setEditName] = useState('');

  // Controle da interface

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [listMessage, setListMessage] = useState('');
  const [message, setMessage] = useState('');

  const currentPlan = plans.find(
    (plan) => plan.id === selectedPlan
  );

  // Carregar planos

  async function loadPlans(
    targetPage = page,
    term = appliedSearch
  ) {
    setLoading(true);
    setListMessage('');

    try {
      const result =
        await plataformaService.listPlans(
          targetPage,
          term
        );

      setPlans(result.plans);
      setPage(result.page);
      setHasMore(result.hasMore);
      setAppliedSearch(term);

      if (
        selectedPlan &&
        !result.plans.some(
          (plan) => plan.id === selectedPlan
        )
      ) {
        setSelectedPlan('');
        setEditName('');
      }
    } catch {
      setListMessage(
        'Não foi possível carregar os planos.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPlans(1, '');
  }, []);

  // Busca

  function handleSearch(event) {
    event.preventDefault();

    if (loading || saving) return;

    loadPlans(1, search.trim());
  }

  // Atualização dos campos

  function updateField(field, value) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  // Preparar valores do plano

  function planValues() {
    return {
      amount: form.amount.trim().replace(',', '.'),
      userLimit: Number(form.userLimit),
      courtLimit: Number(form.courtLimit),
      trialDays: Number(form.trialDays),
      toleranceDays: Number(form.toleranceDays),
    };
  }

  // Validar valores

  function validateValues() {
    const values = planValues();

    if (
      !/^\d+(\.\d{1,2})?$/.test(values.amount) ||
      !Number.isFinite(Number(values.amount))
    ) {
      setMessage(
        'Informe um valor monetário válido.'
      );

      return false;
    }

    const fields = [
      'userLimit',
      'courtLimit',
      'trialDays',
      'toleranceDays',
    ];

    const valid = fields.every((field) =>
      form[field].trim() !== '' &&
      Number.isSafeInteger(values[field]) &&
      values[field] >= 0
    );

    if (!valid) {
      setMessage(
        'Os limites e dias devem ser números inteiros não negativos.'
      );

      return false;
    }

    return true;
  }

  // Cadastrar plano

  async function createPlan(event) {
    event.preventDefault();

    if (saving || loading) return;

    setMessage('');

    if (!form.name.trim()) {
      setMessage('Informe o nome do plano.');
      return;
    }

    if (!validateValues()) return;

    setSaving(true);

    try {
      await plataformaService.createPlan(
        {
          name: form.name.trim(),
          ...planValues(),
        },
        csrf
      );

      setForm({ ...initialForm });
      setFormMode(null);
      setSearch('');
      setSelectedPlan('');
      setEditName('');

      setMessage(
        'Plano cadastrado com sucesso.'
      );

      await loadPlans(1, '');
    } catch {
      setMessage(
        'Não foi possível cadastrar o plano.'
      );
    } finally {
      setSaving(false);
    }
  }

  // Selecionar plano existente

  function selectPlan(id) {
    setSelectedPlan(id);
    setMessage('');

    const plan = plans.find(
      (item) => item.id === id
    );

    setEditName(plan?.name || '');
  }

  // Criar nova versão

  async function createVersion() {
    if (saving || loading) return;

    setMessage('');

    if (!currentPlan) {
      setMessage('Selecione um plano.');
      return;
    }

    if (!validateValues()) return;

    setSaving(true);

    try {
      await plataformaService.createPlanVersion(
        currentPlan.id,
        planValues(),
        csrf
      );

      setFormMode(null);
      setMessage(
        'Nova versão cadastrada com sucesso.'
      );

      await loadPlans();
    } catch {
      setMessage(
        'Não foi possível criar a versão do plano.'
      );
    } finally {
      setSaving(false);
    }
  }

  // Atualizar plano

  async function updatePlan(change) {
    if (!currentPlan || saving || loading) return;

    setSaving(true);
    setMessage('');

    try {
      await plataformaService.updatePlan(
        currentPlan.id,
        change,
        csrf
      );

      setMessage(
        'Plano atualizado com sucesso.'
      );

      await loadPlans();
    } catch {
      setMessage(
        'Não foi possível atualizar o plano.'
      );
    } finally {
      setSaving(false);
    }
  }

  // Alterar nome

  function saveName() {
    if (!editName.trim()) {
      setMessage('Informe o nome do plano.');
      return;
    }

    updatePlan({
      name: editName.trim(),
    });
  }

  // Ativar ou inativar

  function toggleStatus() {
    if (!currentPlan) return;

    updatePlan({
      active: !currentPlan.active,
    });
  }

  return (
    <>
      {/* Listagem */}

      <section>
        <h2>Planos comerciais</h2>

        <p>
          Gerencie os planos oferecidos
          às arenas da plataforma.
        </p>

        <form onSubmit={handleSearch}>
          <CampoInput
            label="Buscar plano"
            placeholder="Informe o nome do plano"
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
          <p>Carregando planos...</p>
        ) : listMessage ? (
          <p role="status">{listMessage}</p>
        ) : plans.length === 0 ? (
          <p>Nenhum plano encontrado.</p>
        ) : (
          <ul>
            {plans.map((plan) => (
              <li key={plan.id}>
                <strong>{plan.name}</strong>

                {' — '}

                <StatusBadge status={plan.active} />

                <p>
                  Versões cadastradas:{' '}
                  {plan.versions?.length || 0}
                </p>

                <button
                  type="button"
                  className="secondary"
                  disabled={saving}
                  onClick={() => selectPlan(plan.id)}
                >
                  Gerenciar plano
                </button>
              </li>
            ))}
          </ul>
        )}

        <PaginacaoLista
          page={page}
          hasMore={hasMore}
          loading={loading || saving}
          onPageChange={(targetPage) =>
            loadPlans(targetPage)
          }
        />
      </section>

      {/* Cadastro e valores */}

      <button type="button" onClick={() => { setMessage(''); setFormMode('create'); }}>+ Novo plano</button>
      {formMode && <Modal title={formMode === 'version' ? 'Criar versão' : 'Cadastrar plano'} busy={saving} onClose={() => setFormMode(null)}>
      <form onSubmit={event => { if (formMode === 'version') { event.preventDefault(); createVersion(); } else createPlan(event); }}>
        <h2>{formMode === 'version' ? 'Criar versão' : 'Cadastrar plano'}</h2>

        <fieldset disabled={saving}>
          <legend>Dados comerciais</legend>

          {formMode !== 'version' && <CampoInput
            label="Nome do novo plano"
            placeholder="Ex.: Plano Profissional"
            value={form.name}
            onChange={(event) =>
              updateField('name', event.target.value)
            }
          />}

          <CampoInput
            label="Mensalidade (R$)"
            placeholder="Ex.: 150,00"
            inputMode="decimal"
            required
            value={form.amount}
            onChange={(event) =>
              updateField('amount', event.target.value)
            }
          />

          {[
            ['userLimit', 'Limite de usuários'],
            ['courtLimit', 'Limite de quadras'],
            ['trialDays', 'Dias de teste'],
            ['toleranceDays', 'Dias de tolerância'],
          ].map(([field, label]) => (
            <CampoInput
              key={field}
              label={label}
              type="number"
              min={0}
              step={1}
              required
              value={form[field]}
              onChange={(event) =>
                updateField(
                  field,
                  event.target.value
                )
              }
            />
          ))}
        </fieldset>

        <button
          type="submit"
          disabled={saving || loading}
        >
          {saving ? 'Aguarde...' : formMode === 'version' ? 'Criar versão' : 'Cadastrar plano'}
        </button>
        {message && <p role="status">{message}</p>}
      </form>
      </Modal>}

      {/* Gerenciamento de plano existente */}

      <section>
        <h2>Gerenciar plano existente</h2>

        <CampoSelect
          label="Selecione o plano"
          value={selectedPlan}
          disabled={saving || loading}
          options={plans.map((plan) => ({
            value: plan.id,
            label: plan.name,
          }))}
          onChange={(event) =>
            selectPlan(event.target.value)
          }
        />

        {currentPlan && (
          <>
            <CampoInput
              label="Nome do plano"
              value={editName}
              disabled={saving}
              onChange={(event) =>
                setEditName(event.target.value)
              }
            />

            <button
              type="button"
              className="secondary"
              disabled={saving || loading}
              onClick={saveName}
            >
              Salvar nome
            </button>

            <button
              type="button"
              className="secondary"
              disabled={saving || loading}
              onClick={toggleStatus}
            >
              {currentPlan.active
                ? 'Inativar plano'
                : 'Ativar plano'}
            </button>

            <h3>Versões cadastradas</h3>

            {currentPlan.versions?.length ? (
              <ul>
                {currentPlan.versions.map(
                  (version, index) => (
                    <li key={version.id}>
                      <strong>
                        Versão{' '}
                        {version.version ?? index + 1}
                      </strong>

                      <p>
                        Mensalidade:{' '}
                        {formatCurrency(version.amount)}
                      </p>

                      <p>
                        Limite de usuários:{' '}
                        {version.userLimit}
                      </p>

                      <p>
                        Limite de quadras:{' '}
                        {version.courtLimit}
                      </p>

                      <p>
                        Dias de teste:{' '}
                        {version.trialDays}
                      </p>

                      <p>
                        Dias de tolerância:{' '}
                        {version.toleranceDays}
                      </p>
                    </li>
                  )
                )}
              </ul>
            ) : (
              <p>Nenhuma versão cadastrada.</p>
            )}

            <h3>Criar nova versão</h3>

            <p>
              Informe os valores comerciais da nova versão.
            </p>

            <button
              type="button"
              disabled={saving || loading}
              onClick={() => { setMessage(''); setFormMode('version'); }}
            >
              Criar nova versão
            </button>
          </>
        )}
      </section>

      <p role="status">{message}</p>
    </>
  );
}
