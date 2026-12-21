import React, { useEffect, useRef, useState } from 'react';
import { Plus, Save, Pencil } from 'lucide-react';

import Modal from '../Modal.jsx';
import contaPagarService from '../../services/contaPagarService.js';

import {
  moneyToDecimal,
  todayCivil,
  financialError,
} from '../../utils/financeiro.js';

// Carrega todas as páginas de categorias.

async function loadCategories(status = 'ALL') {
  const categories = [];
  let page = 1;

  while (true) {
    const result = await contaPagarService.listCategories({
      page,
      status,
    });

    categories.push(...result.categories);

    if (!result.hasMore) return categories;

    page++;
  }
}

// Cadastro de despesa.

export default function CadastroDespesa({
    payable = null,
  csrf,
  onClose,
  onSaved,
}) {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState(() => ({
    description: payable?.description ?? '',
    categoryId: payable?.categoryId ?? '',
    beneficiary: payable?.beneficiary ?? '',
    amount: payable?.amount ?? '',
    competenceDate:
        payable?.competenceDate?.slice(0, 10) ?? todayCivil(),
    dueDate: payable?.dueDate?.slice(0, 10) ?? '',
    }));

  const operationKey = useRef(null);
  const submitting = useRef(false);

  useEffect(() => {
    let active = true;

    loadCategories('ACTIVE')
      .then(items => {
        if (active) setCategories(items);
      })
      .catch(error => {
        if (active) {
          setError(financialError(
            error,
            'Não foi possível carregar as categorias.'
          ));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function change(event) {
    const { name, value } = event.target;

    setForm(current => ({
      ...current,
      [name]: value,
    }));
  }

  async function submit(event) {
    event.preventDefault();

    if (submitting.current || loading) return;

    setError('');

    let amount;

    try {
      amount = moneyToDecimal(form.amount, {
        allowZero: false,
      });
    } catch (error) {
      setError(error.message);
      return;
    }

    if (!operationKey.current) {
      operationKey.current = crypto.randomUUID();
    }

    submitting.current = true;
    setBusy(true);

    try {
        const data = {
        ...form,
        description: form.description.trim(),
        beneficiary: form.beneficiary.trim() || null,
        dueDate: form.dueDate || null,
        amount,
        };

        if (payable) {
        await contaPagarService.update(
            payable.id,
            {
            ...data,
            expectedUpdatedAt: payable.updatedAt,
            },
            csrf
        );
        } else {
        await contaPagarService.create({
            ...data,
            operationKey: operationKey.current,
        }, csrf);
        }

            onSaved();
            } catch (error) {
            setError(financialError(
                error,
                'Não foi possível cadastrar a despesa.'
            ));
            } finally {
            submitting.current = false;
            setBusy(false);
            }
        }

        const availableCategories = [
            ...categories,
            ...(payable?.category &&
                !categories.some(item => item.id === payable.categoryId)
                ? [payable.category]
                : []),
            ];

  return (
    <Modal
    title={payable ? 'Editar despesa' : 'Nova despesa'}
    busy={busy}
      onClose={onClose}
    >
      <form
        className="expense-modal-form"
        onSubmit={submit}
      >
        <fieldset disabled={busy || loading}>

          <label>
            Descrição *

            <input
              name="description"
              value={form.description}
              onChange={change}
              maxLength={300}
              required
              placeholder="Ex.: Conta de energia"
            />
          </label>

          <label>
            Categoria *

            <select
              name="categoryId"
              value={form.categoryId}
              onChange={change}
              required
            >
              <option value="">Selecione</option>

              {availableCategories.map(category => (
                <option
                  key={category.id}
                  value={category.id}
                >
                  {category.name}
                </option>
              ))}
            </select>
          </label>

          {!loading && availableCategories.length === 0 && (
            <p className="financial-empty">
              Cadastre uma categoria ativa antes de continuar.
            </p>
          )}

          <label>
            Favorecido (opcional)

            <input
              name="beneficiary"
              value={form.beneficiary}
              onChange={change}
              maxLength={200}
              placeholder="Pessoa ou empresa"
            />
          </label>

          <label>
            Valor *

            <input
              name="amount"
              inputMode="decimal"
              value={form.amount}
              onChange={change}
              placeholder="0,00"
              required
            />
          </label>

          <div className="expense-date-grid">
            <label>
              Competência *

              <input
                name="competenceDate"
                type="date"
                value={form.competenceDate}
                onChange={change}
                required
              />
            </label>

            <label>
              Vencimento (opcional)

              <input
                name="dueDate"
                type="date"
                value={form.dueDate}
                onChange={change}
              />
            </label>
          </div>
        </fieldset>

        {error && (
          <p className="campo-erro" role="alert">
            {error}
          </p>
        )}

        <div className="financial-actions">
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancelar
          </button>

          <button
            type="submit"
            disabled={loading || busy || !availableCategories.length}
          >
            <Save size={17} />

        {busy
        ? 'Salvando...'
        : payable
            ? 'Salvar alterações'
            : 'Cadastrar despesa'}
        </button>
        </div>
      </form>
    </Modal>
  );
}

// Gerenciamento de categorias.

export function CategoriasDespesa({
    csrf,
    onClose,
    onChanged,

}) {
    const [categories, setCategories] = useState([]);
    const [name, setName] = useState('');
    const [editing, setEditing] = useState(null);

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const [revision, setRevision] = useState(0);
    const submitting = useRef(false);

    useEffect(() => {
        let active = true;

        setLoading(true);

        loadCategories()
        .then(items => {
            if (active) setCategories(items);
        })
        .catch(error => {
            if (active) {
            setError(financialError(
                error,
                'Não foi possível carregar as categorias.'
            ));
            }
        })
        .finally(() => {
            if (active) setLoading(false);
        });

        return () => {
        active = false;
        };
    }, [revision]);

    function clearEdit() {
        setEditing(null);
        setName('');
    }

    async function mutate(action) {
        if (submitting.current || loading) return;

        submitting.current = true;
        setBusy(true);
        setError('');

        try {
        await action();

        clearEdit();
        setRevision(value => value + 1);
        onChanged?.();
        } catch (error) {
        setError(financialError(
            error,
            'Não foi possível salvar a categoria.'
        ));
        } finally {
        submitting.current = false;
        setBusy(false);
        }
    }

    function submit(event) {
        event.preventDefault();

        if (!name.trim()) return;

        const data = { name: name.trim() };

        mutate(() =>
        editing
            ? contaPagarService.updateCategory(
                editing.id,
                data,
                csrf
            )
            : contaPagarService.createCategory(data, csrf)
        );
    }

    return (
        <Modal
        title="Categorias de despesas"
        onClose={onClose}
        busy={busy}
        >
        <form
            className="expense-modal-form"
            onSubmit={submit}
        >
            <label>
            {editing ? 'Editar categoria' : 'Nova categoria'}

            <input
                value={name}
                onChange={event => setName(event.target.value)}
                placeholder="Ex.: Energia"
                maxLength={120}
                disabled={busy || loading}
                required
            />
            </label>

            <div className="financial-actions">
            {editing && (
                <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={clearEdit}
                >
                Cancelar edição
                </button>
            )}

            <button
                type="submit"
                disabled={busy || loading || !name.trim()}
            >
                {editing ? <Save size={17} /> : <Plus size={17} />}

                {editing ? 'Salvar' : 'Adicionar'}
            </button>
            </div>
        </form>

        {error && (
            <p className="campo-erro" role="alert">
            {error}
            </p>
        )}

        <div className="expense-category-list">
            {loading ? (
            <p>Carregando categorias...</p>
            ) : categories.length === 0 ? (
            <p>Nenhuma categoria cadastrada.</p>
            ) : categories.map(category => (
            <div
                key={category.id}
                className="expense-category-row"
            >
                <div>
                <strong>{category.name}</strong>

                <small>
                    {category.active ? 'Ativa' : 'Inativa'}
                </small>
                </div>

                <div className="expense-category-actions">
                <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    aria-label={`Editar ${category.name}`}
                    onClick={() => {
                    setEditing(category);
                    setName(category.name);
                    }}
                >
                    <Pencil size={16} />
                </button>

                <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => mutate(() =>
                    contaPagarService.updateCategory(
                        category.id,
                        { active: !category.active },
                        csrf
                    )
                    )}
                >
                    {category.active ? 'Inativar' : 'Ativar'}
                </button>
                </div>
            </div>
            ))}
        </div>
        </Modal>
    );
    }