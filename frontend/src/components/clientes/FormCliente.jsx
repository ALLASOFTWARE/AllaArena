import React, { useState } from 'react';

import Modal from '../Modal.jsx';
import CampoInput from '../CampoInput.jsx';
import CampoTextarea from '../CampoTextarea.jsx';
import { clientFormData, clientToForm } from '../../utils/clientes.js';

// Usado no cadastro (lista) e na edição (ficha do cliente).
export default function FormCliente({ client, busy, error, onSave, onClose }) {
  const [form, setForm] = useState(() => clientToForm(client));
  const [errors, setErrors] = useState({});

  function change(event) {
    const { name, value } = event.target;
    setForm(previous => ({ ...previous, [name]: value }));
    setErrors(previous => ({ ...previous, [name]: undefined }));
  }

  function submit(event) {
    event.preventDefault();
    if (busy) return;

    const result = clientFormData(form);
    setErrors(result.errors);

    const [firstError] = Object.keys(result.errors);
    if (firstError) {
      event.currentTarget.elements[firstError]?.focus();
      return;
    }
    onSave(result.data);
  }

  const field = name => ({ name, value: form[name], onChange: change, error: errors[name], disabled: busy });

  return (
    <Modal title={client ? 'Editar cliente' : 'Novo cliente'} busy={busy} onClose={onClose}>
      <form className="client-form" onSubmit={submit} noValidate>
        <CampoInput label="Nome" required maxLength={200} autoComplete="off" {...field('name')} />
        <CampoInput label="Telefone (opcional)" type="tel" placeholder="(41) 99999-0000" autoComplete="off" {...field('phone')} />
        <div className="client-form-grid">
          <CampoInput label="CPF (opcional)" inputMode="numeric" autoComplete="off" {...field('cpf')} />
          <CampoInput label="Nascimento (opcional)" type="date" {...field('birthDate')} />
        </div>
        <CampoInput label="Limite de fiado em reais (opcional)" inputMode="decimal" placeholder="Em branco, sem limite" {...field('creditLimit')} />
        <CampoTextarea label="Observações (opcional)" maxLength={4000} rows={3} {...field('notes')} />

        {error && <p className="financial-feedback error" role="alert">{error}</p>}
        <div className="financial-actions">
          <button type="button" className="secondary" disabled={busy} onClick={onClose}>Cancelar</button>
          <button type="submit" disabled={busy}>{busy ? 'Salvando...' : client ? 'Salvar alterações' : 'Salvar cliente'}</button>
        </div>
      </form>
    </Modal>
  );
}
