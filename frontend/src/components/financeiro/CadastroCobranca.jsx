import React, { useRef, useState } from 'react';
import { Save, X } from 'lucide-react';
import CampoInput from '../CampoInput.jsx';
import CampoTextarea from '../CampoTextarea.jsx';
import ClienteSearchSelect from '../ClienteSearchSelect.jsx';
import { moneyToDecimal, todayCivil } from '../../utils/financeiro.js';

export default function CadastroCobranca({
  busy = false,
  fixedClient = null,
  onSave,
  onCancel,
}) {
  const [client, setClient] = useState(null);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [competenceDate, setCompetenceDate] = useState(todayCivil);
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState('');
  const operationKey = useRef(null);
  const submitting = useRef(false);
  const selectedClient = fixedClient || client;

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy || submitting.current) return;
    setError('');

    if (!selectedClient?.id) {
      setError('Selecione o cliente da cobrança.');
      return;
    }

    let decimalAmount;
    try {
      decimalAmount = moneyToDecimal(amount, { allowZero: false });
    } catch (error) {
      setError(error.message);
      return;
    }
    if (!operationKey.current) {
      operationKey.current = crypto.randomUUID();
    }

    submitting.current = true;
    try {
      const success = await onSave({
        clientId: selectedClient.id,
        description: description.trim(),
        amount: decimalAmount,
        competenceDate,
        dueDate: dueDate || null,
        operationKey: operationKey.current,
      });
      if (success) operationKey.current = null;
    } finally {
      submitting.current = false;
    }
  }

  return (
    <section className="financial-form-card">
      {!fixedClient && <h2>Nova cobrança avulsa</h2>}
      <form onSubmit={handleSubmit}>
        {fixedClient ? (
          <div className="financial-context">
            <div>
              <span>Cliente</span>
              <strong>{fixedClient.name}</strong>
            </div>
          </div>
        ) : (
          <ClienteSearchSelect
            label="Cliente"
            value={client}
            onChange={setClient}
            disabled={busy}
          />
        )}
        <CampoTextarea
          label="Descrição (opcional)"
          placeholder="Descreva a origem da cobrança"
          value={description}
          onChange={event => setDescription(event.target.value)}
          maxLength={300}
          rows={3}
          disabled={busy}
        />
        <div className="financial-fields-grid">
          <CampoInput
            label="Valor da cobrança (R$)"
            placeholder="0,00"
            value={amount}
            inputMode="decimal"
            onChange={event => setAmount(event.target.value)}
            required
            disabled={busy}
          />
          <CampoInput
            label="Competência"
            type="date"
            value={competenceDate}
            onChange={event => setCompetenceDate(event.target.value)}
            required
            disabled={busy}
          />
          <CampoInput
            label="Vencimento (opcional)"
            type="date"
            value={dueDate}
            onChange={event => setDueDate(event.target.value)}
            disabled={busy}
          />
        </div>
        {error && <p className="campo-erro" role="alert">{error}</p>}
        <div className="financial-actions">
          <button type="submit" disabled={busy}>
            <Save size={17} />
            {busy ? 'Registrando...' : 'Registrar cobrança'}
          </button>
          <button type="button" className="secondary" disabled={busy} onClick={onCancel}>
            <X size={17} /> Cancelar
          </button>
        </div>
      </form>
    </section>
  );
}