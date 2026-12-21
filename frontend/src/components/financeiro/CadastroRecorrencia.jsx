import React, { useEffect, useState } from 'react';

import Modal from '../Modal.jsx';
import contaPagarService from '../../services/contaPagarService.js';

import {
  moneyToDecimal,
  todayCivil,
  financialError,
} from '../../utils/financeiro.js';

export default function CadastroRecorrencia({
  rule = null,
  busy = false,
  error = '',
  onSave,
  onClose,
}) {
  const firstDate = rule?.firstDueDate
    ? rule.firstDueDate.slice(0, 10)
    : todayCivil();

  const [form, setForm] = useState({
    description: rule?.description || '',
    categoryId: rule?.categoryId || rule?.category?.id || '',
    beneficiary: rule?.beneficiary || '',
    mode: rule?.mode || 'FIXED',
    frequency: rule?.frequency || 'MONTHLY',
    fixedAmount: rule?.fixedAmount != null
      ? String(rule.fixedAmount).replace('.', ',')
      : '',
    firstDueDate: firstDate,
    anchorDay: rule?.anchorDay || Number(firstDate.slice(8, 10)),
    endDate: rule?.endDate?.slice(0, 10) || '',
  });

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [categoryError, setCategoryError] = useState('');
  const [localError, setLocalError] = useState('');

  const calendarLocked = (rule?._count?.occurrences || 0) > 0;

  useEffect(() => {
    let active = true;

    async function loadCategories() {
      try {
        const items = new Map();

        let page = 1;
        let hasMore = true;

        while (hasMore && active) {
          const result = await contaPagarService.listCategories({
            page,
            status: 'ACTIVE',
          });

          for (const category of result.categories) {
            items.set(category.id, category);
          }

          hasMore = result.hasMore;
          page += 1;
        }

        if (rule?.category && !items.has(rule.category.id)) {
          items.set(rule.category.id, rule.category);
        }

        if (active) {
          setCategories([...items.values()]);
        }
      } catch (error) {
        if (active) {
          setCategoryError(financialError(
            error,
            'Não foi possível carregar as categorias.'
          ));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadCategories();

    return () => {
      active = false;
    };
  }, [rule]);

  function change(event) {
    const { name, value } = event.target;

    setForm(current => ({
      ...current,
      [name]: value,

      ...(name === 'firstDueDate' && value
        ? { anchorDay: Number(value.slice(8, 10)) }
        : {}),
    }));

    setLocalError('');
  }

  function submit(event) {
    event.preventDefault();

    if (busy || loading || categoryError) return;

    setLocalError('');

    try {
      const data = {
        description: form.description.trim(),
        categoryId: form.categoryId,
        beneficiary: form.beneficiary.trim() || null,
        mode: form.mode,
        frequency: form.frequency,

        fixedAmount: form.mode === 'FIXED'
          ? moneyToDecimal(form.fixedAmount, {
              allowZero: false,
            })
          : null,

        firstDueDate: form.firstDueDate,

        anchorDay: form.frequency === 'WEEKLY'
          ? null
          : Number(form.anchorDay),

        endDate: form.endDate || null,
      };

      onSave(data);
    } catch (error) {
      setLocalError(error.message);
    }
  }

  return (
    <Modal
      title={rule ? 'Editar recorrência' : 'Nova recorrência'}
      onClose={onClose}
      busy={busy}
    >
      <form
        className="expense-modal-form"
        onSubmit={submit}
      >
        <fieldset disabled={busy}>

          <label>
            Descrição

            <input
              name="description"
              value={form.description}
              onChange={change}
              placeholder="Ex.: Aluguel da arena"
              maxLength={300}
              required
            />
          </label>

          <label>
            Categoria

            <select
              name="categoryId"
              value={form.categoryId}
              onChange={change}
              required
              disabled={loading || Boolean(categoryError)}
            >
              <option value="">
                {loading ? 'Carregando...' : 'Selecione'}
              </option>

              {categories.map(category => (
                <option
                  key={category.id}
                  value={category.id}
                >
                  {category.name}
                  {!category.active ? ' (Inativa)' : ''}
                </option>
              ))}
            </select>
          </label>

          {!loading && !categoryError && !categories.length && (
            <p className="campo-erro">
              Cadastre uma categoria antes de criar a recorrência.
            </p>
          )}

          <label>
            Favorecido (opcional)

            <input
              name="beneficiary"
              value={form.beneficiary}
              onChange={change}
              maxLength={200}
            />
          </label>

          <label>
            Tipo de despesa

            <select
              name="mode"
              value={form.mode}
              onChange={change}
            >
              <option value="FIXED">Valor fixo</option>
              <option value="VARIABLE">Valor variável</option>
            </select>
          </label>

          {form.mode === 'FIXED' ? (
            <label>
              Valor (R$)

              <input
                name="fixedAmount"
                value={form.fixedAmount}
                onChange={change}
                inputMode="decimal"
                placeholder="0,00"
                required
              />
            </label>
          ) : (
            <p className="recurring-note">
              O valor será informado a cada ocorrência.
            </p>
          )}

          <label>
            Periodicidade

            <select
              name="frequency"
              value={form.frequency}
              onChange={change}
              disabled={calendarLocked}
            >
              <option value="WEEKLY">Semanal</option>
              <option value="MONTHLY">Mensal</option>
              <option value="YEARLY">Anual</option>
            </select>
          </label>

          <div className="expense-date-grid">
            <label>
              Primeiro vencimento

              <input
                type="date"
                name="firstDueDate"
                value={form.firstDueDate}
                onChange={change}
                required
                disabled={calendarLocked}
              />
            </label>

            <label>
              Data final (opcional)

              <input
                type="date"
                name="endDate"
                value={form.endDate}
                min={form.firstDueDate}
                onChange={change}
              />
            </label>
          </div>

          {form.frequency !== 'WEEKLY' && (
            <label>
              Dia de vencimento

              <input
                type="number"
                name="anchorDay"
                min="1"
                max="31"
                step="1"
                value={form.anchorDay}
                onChange={change}
                required
                disabled={calendarLocked}
              />

              <small>
                Em meses mais curtos, será considerado
                o último dia do mês.
              </small>
            </label>
          )}

          {calendarLocked && (
            <p className="expense-history-notice">
              A periodicidade e o primeiro vencimento
              são preservados porque esta recorrência
              já possui histórico.
            </p>
          )}

        </fieldset>

        {(categoryError || localError || error) && (
          <p className="campo-erro" role="alert">
            {categoryError || localError || error}
          </p>
        )}

        <div className="financial-actions">
          <button
            type="button"
            className="secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancelar
          </button>

          <button
            type="submit"
            disabled={
              busy ||
              loading ||
              Boolean(categoryError) ||
              !categories.length
            }
          >
            {busy
              ? 'Salvando...'
              : rule
                ? 'Salvar alterações'
                : 'Cadastrar recorrência'}
          </button>
        </div>
      </form>
    </Modal>
  );
}