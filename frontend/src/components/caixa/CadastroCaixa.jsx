import React, { useState } from 'react';

import { Save, X } from 'lucide-react';

import CampoInput from '../CampoInput.jsx';

export default function CadastroCaixa({
  register = null,
  busy = false,
  onSave,
  onCancel,
}) {
  const [name, setName] = useState(
    register?.name || ''
  );

  const [error, setError] = useState('');

  const editing = Boolean(register);

  async function handleSubmit(event) {
    event.preventDefault();

    if (busy) return;

    const trimmed = name.trim();

    if (!trimmed) {
      setError('Informe o nome do caixa.');
      return;
    }

    setError('');

    const success = await onSave(
      { name: trimmed },
      register?.id
    );

    if (success && !editing) {
      setName('');
    }
  }

  return (
    <section className="cash-form-card">
      <h2>
        {editing ? 'Editar caixa' : 'Cadastrar caixa'}
      </h2>

      <form onSubmit={handleSubmit}>
        <CampoInput
          label="Nome do caixa"
          placeholder="Ex.: Caixa principal"
          value={name}
          onChange={event =>
            setName(event.target.value)
          }
          required
          maxLength={120}
          disabled={busy}
          error={error}
        />

        <div className="cash-form-actions">
          <button
            type="submit"
            disabled={busy}
          >
            <Save size={17} />

            {busy
              ? 'Salvando...'
              : editing
                ? 'Salvar alterações'
                : 'Cadastrar caixa'}
          </button>

          {onCancel && (
            <button
              type="button"
              className="secondary"
              onClick={onCancel}
              disabled={busy}
            >
              <X size={17} />
              Cancelar
            </button>
          )}
        </div>
      </form>
    </section>
  );
}