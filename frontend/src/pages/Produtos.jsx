import React, { useEffect, useRef, useState } from 'react';
import { Plus, Pencil, RefreshCw, Search, ArrowLeftRight, History, Settings2, AlertCircle } from 'lucide-react';
import Modal from '../components/Modal.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';
import produtoService from '../services/produtoService.js';
import { hasPermission } from '../utils/permissoes.js';
import { formatCurrency, financialError } from '../utils/financeiro.js';
import { stockQuantity, stockMilli, formatQuantity, movementPreview, stockPrice } from '../utils/estoque.js';
import '../components/financeiro/financeiro.css';
import './Produtos.css';

const filtersInitial = { search: '', categoryId: '', status: 'ACTIVE', stock: 'ALL' };
const movementLabels = { INITIAL: 'Estoque inicial', ENTRY: 'Entrada', EXIT: 'Saída', ADJUSTMENT: 'Ajuste', SALE: 'Venda', SALE_REVERSAL: 'Devolução de venda' };
const inputDecimal = value => String(value ?? '').replace('.', ',');
const dateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
function formatDateTime(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? dateFormatter.format(date) : '—';
}

function storageKey(user) {
  return 'alla-stock-pending:' + user.arena.id + ':' + user.id;
}
function readPending(user) {
  try {
    const operation = JSON.parse(sessionStorage.getItem(storageKey(user)));
    if (operation?.data?.operationKey && (operation.kind === 'create' || (operation.kind === 'move' && operation.id))) return operation;
  } catch { /* O envio exige armazenamento antes de iniciar. */ }
  return null;
}
function ErrorMessage({ error }) {
  return error ? <p className="financial-feedback error" role="alert">{error}</p> : null;
}
function Status({ active, feminine = false }) {
  return <span className={'stock-badge ' + (active ? 'good' : 'muted')}>{active ? (feminine ? 'Ativa' : 'Ativo') : (feminine ? 'Inativa' : 'Inativo')}</span>;
}
function StockStatus({ product }) {
  if (product.negativeStock) return <span className="stock-badge danger">Estoque negativo</span>;
  if (stockMilli(product.stockQuantity) === 0n) return <span className="stock-badge warning">Sem estoque</span>;
  if (product.lowStock) return <span className="stock-badge warning">Estoque baixo</span>;
  return <span className="stock-badge good">Disponível</span>;
}
function Actions({ busy, blocked = false, onClose, text = 'Salvar' }) {
  return (
    <div className="financial-actions stock-dialog-actions">
      <button className="secondary" type="button" disabled={busy} onClick={onClose}>Cancelar</button>
      <button type="submit" disabled={busy || blocked}>{busy ? 'Salvando...' : text}</button>
    </div>
  );
}

function ProductForm({ product, categories, loadingCategories, categoryError, canAdjust, busy, error, onSave, onClose }) {
  const [form, setForm] = useState({
    name: product?.name ?? '', categoryId: product?.categoryId ?? '',
    description: product?.description ?? '', unit: product?.unit ?? 'UN',
    salePrice: inputDecimal(product?.salePrice),
    minimumStock: inputDecimal(product?.minimumStock ?? '0'),
    initialStock: '0', active: product?.active ?? true,
  });
  const [localError, setLocalError] = useState('');
  const available = categories.filter(category => category.active || category.id === product?.categoryId);
  if (product?.category && !available.some(item => item.id === product.categoryId)) available.push(product.category);
  function change(event) {
    const { name, value } = event.target;
    setForm(previous => ({ ...previous, [name]: value }));
    setLocalError('');
  }
  function submit(event) {
    event.preventDefault();
    if (busy || loadingCategories || categoryError) return;
    try {
      const data = {
        name: form.name.trim(), categoryId: form.categoryId, description: form.description.trim() || null,
        unit: form.unit.trim().toUpperCase(), salePrice: stockPrice(form.salePrice),
        minimumStock: stockQuantity(form.minimumStock),
      };
      if (!data.name || !data.unit || !data.categoryId) throw new Error('Preencha nome, categoria e unidade.');
      onSave(product
        ? { ...data, active: form.active, expectedUpdatedAt: product.updatedAt }
        : { ...data, initialStock: canAdjust ? stockQuantity(form.initialStock) : '0.000' });
    } catch (err) { setLocalError(err.message); }
  }
  return (
    <Modal title={product ? 'Editar produto' : 'Novo produto'} busy={busy} onClose={onClose}>
      <form className="stock-form" onSubmit={submit}>
        <fieldset disabled={busy}>
          <label>Nome do produto
            <input name="name" value={form.name} onChange={change} maxLength={150} placeholder="Ex.: Água mineral" required />
          </label>
          <label>Categoria
            <select name="categoryId" value={form.categoryId} onChange={change} required disabled={loadingCategories || Boolean(categoryError)}>
              <option value="">{loadingCategories ? 'Carregando categorias...' : 'Selecione'}</option>
              {available.map(category => <option key={category.id} value={category.id}>{category.name}{!category.active ? ' (Inativa)' : ''}</option>)}
            </select>
          </label>
          {!loadingCategories && !categoryError && available.length === 0 && <p className="stock-note">Cadastre uma categoria na aba Categorias.</p>}
          <label>Descrição (opcional)
            <textarea name="description" value={form.description} onChange={change} rows={2} maxLength={500}/>
          </label>
          <div className="stock-form-grid">
            <label>Preço de venda (R$)
              <input name="salePrice" value={form.salePrice} onChange={change} inputMode="decimal" placeholder="0,00" required />
            </label>
            <label>Unidade de medida
              <input name="unit" value={form.unit} onChange={change} maxLength={20} placeholder="UN, KG, L" required />
            </label>
          </div>
          {product && <p className="stock-note">A unidade deve ser preservada após movimentações de estoque.</p>}
          <div className="stock-form-grid">
            <label>Estoque mínimo
              <input name="minimumStock" value={form.minimumStock} onChange={change} inputMode="decimal" required/>
            </label>
            {!product && canAdjust && (
              <label>Estoque inicial
                <input name="initialStock" value={form.initialStock} onChange={change} inputMode="decimal" required/>
              </label>
            )}
          </div>
          {product && (
            <label>Situação
              <select value={form.active ? 'ACTIVE' : 'INACTIVE'} onChange={event => setForm(previous => ({ ...previous, active: event.target.value === 'ACTIVE' }))}>
                <option value="ACTIVE">Ativo</option>
                <option value="INACTIVE">Inativo</option>
              </select>
            </label>
          )}
        </fieldset>
        <ErrorMessage error={categoryError || localError || error}/>
        <Actions busy={busy} blocked={loadingCategories || Boolean(categoryError) || !available.length} onClose={onClose} text={product ? 'Salvar alterações' : 'Cadastrar produto'}/>
      </form>
    </Modal>
  );
}

function CategoryForm({ category, busy, error, onSave, onClose }) {
  const [name, setName] = useState(category?.name || '');
  const [active, setActive] = useState(category?.active ?? true);
  return (
    <Modal title={category ? 'Editar categoria' : 'Nova categoria'} busy={busy} onClose={onClose}>
      <form className="stock-form" onSubmit={event => {
        event.preventDefault();
        if (!name.trim() || busy) return;
        onSave(category ? { name: name.trim(), active, expectedUpdatedAt: category.updatedAt } : { name: name.trim() });
      }}>
        <fieldset disabled={busy}>
          <label>Nome da categoria
            <input value={name} onChange={event => setName(event.target.value)} maxLength={120} placeholder="Ex.: Bebidas" required/>
          </label>
          {category && <label>Situação
            <select value={active ? 'ACTIVE' : 'INACTIVE'} onChange={event => setActive(event.target.value === 'ACTIVE')}>
              <option value="ACTIVE">Ativa</option>
              <option value="INACTIVE">Inativa</option>
            </select>
          </label>}
          {category && !active && <p className="stock-note">Os produtos já cadastrados permanecerão vinculados. A categoria não estará disponível para novos produtos.</p>}
        </fieldset>
        <ErrorMessage error={error}/>
        <Actions busy={busy} blocked={!name.trim()} onClose={onClose} text="Salvar categoria"/>
      </form>
    </Modal>
  );
}

function MovementForm({ product, policy, busy, error, onSave, onClose }) {
  const [kind, setKind] = useState('ENTRY');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  let preview = null;
  let previewError = '';
  if (quantity.trim()) {
    try { preview = movementPreview(product.stockQuantity, kind, quantity, policy?.allowNegativeStock ?? true); }
    catch (err) { previewError = err.message; }
  }
  function submit(event) {
    event.preventDefault();
    if (!preview || preview.blocked || preview.unchanged || busy) return;
    onSave({
      kind, quantity: stockQuantity(quantity, { allowZero: kind === 'ADJUSTMENT' }),
      reason: reason.trim() || null,
    });
  }
  return (
    <Modal title="Movimentar estoque" onClose={onClose} busy={busy}>
      <div className="stock-movement-context">
        <strong>{product.name}</strong>
        <span>Saldo atual: <b>{formatQuantity(product.stockQuantity)} {product.unit}</b></span>
      </div>
      <form className="stock-form" onSubmit={submit}>
        <fieldset disabled={busy}>
          <label>Tipo de movimentação
            <select value={kind} onChange={event => { setKind(event.target.value); setQuantity(''); }}>
              <option value="ENTRY">Entrada de estoque</option>
              <option value="EXIT">Saída manual</option>
              <option value="ADJUSTMENT">Ajustar estoque contado</option>
            </select>
          </label>
          <label>{kind === 'ADJUSTMENT' ? 'Quantidade física contada' : 'Quantidade'} ({product.unit})
            <input value={quantity} onChange={event => setQuantity(event.target.value)} inputMode="decimal" placeholder="0" required/>
          </label>
          {kind === 'ADJUSTMENT' && <p className="stock-note">Informe quanto existe fisicamente no estoque. A diferença será calculada automaticamente.</p>}
          <label>Observação (opcional)
            <textarea value={reason} onChange={event => setReason(event.target.value)} rows={2} maxLength={500}/>
          </label>
          {preview && (
            <div className="stock-preview">
              <span>Saldo previsto após a movimentação</span>
              <strong>{formatQuantity(preview.next)} {product.unit}</strong>
              <small>O saldo final será calculado pelo servidor.</small>
            </div>
          )}
          {preview?.negative && (
            <p className="stock-alert" role="status">
              <AlertCircle size={18}/>
              {preview.blocked
                ? 'Estoque insuficiente. A política da arena bloqueia esta saída.'
                : 'Atenção: o saldo ficará negativo. Você ainda pode confirmar esta operação.'}
            </p>
          )}
          {preview?.unchanged && <p className="stock-note">A quantidade informada já corresponde ao saldo atual.</p>}
          {previewError && <p className="campo-erro">{previewError}</p>}
          <p className="stock-note">Movimentações físicas não registram pagamentos nem despesas automaticamente.</p>
        </fieldset>
        <ErrorMessage error={error}/>
        <Actions busy={busy} blocked={!preview || preview.blocked || preview.unchanged} onClose={onClose} text="Confirmar movimentação"/>
      </form>
    </Modal>
  );
}

function PolicyForm({ policy, busy, error, onSave, onClose }) {
  const [allow, setAllow] = useState(policy.allowNegativeStock);
  return (
    <Modal title="Política de estoque" busy={busy} onClose={onClose}>
      <form className="stock-form" onSubmit={event => { event.preventDefault(); if (!busy) onSave({ allowNegativeStock: allow }); }}>
        <fieldset disabled={busy}>
          <label>Quando o estoque for insuficiente
            <select value={allow ? 'ALLOW' : 'BLOCK'} onChange={event => setAllow(event.target.value === 'ALLOW')}>
              <option value="ALLOW">Permitir saída e exibir aviso</option>
              <option value="BLOCK">Bloquear saída</option>
            </select>
          </label>
          <p className="stock-note">Alterar a política não apaga nem corrige saldos negativos existentes. Entradas continuam disponíveis para regularizá-los.</p>
        </fieldset>
        <ErrorMessage error={error}/>
        <Actions busy={busy} onClose={onClose} text="Salvar configuração"/>
      </form>
    </Modal>
  );
}

export default function Produtos({ user, csrf }) {
  const canCreate = hasPermission(user, 'products.create');
  const canEdit = hasPermission(user, 'products.update');
  const canCategories = hasPermission(user, 'products.categories.manage');
  const canStock = hasPermission(user, 'stock.adjust');
  const canHistory = hasPermission(user, 'stock.read');
  const canPolicy = hasPermission(user, 'stock.policy.manage');

  const [tab, setTab] = useState('products');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState(filtersInitial);
  const [filters, setFilters] = useState(filtersInitial);
  const activeFilterCount = [Boolean(filters.categoryId), filters.status !== 'ACTIVE', filters.stock !== 'ALL'].filter(Boolean).length;
  const [historyProduct, setHistoryProduct] = useState(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [listData, setList] = useState({ key: '', items: [], loading: true, hasMore: false, error: '' });
  const [categories, setCategories] = useState([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoryError, setCategoryError] = useState('');
  const [policy, setPolicy] = useState(null);
  const [policyError, setPolicyError] = useState('');
  const [modal, setModal] = useState(null);
  const [selected, setSelected] = useState(null);
  const [pending, setPending] = useState(() => readPending(user));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const submitting = useRef(false);
  const blocked = busy || Boolean(pending);
  const listKey = JSON.stringify({ tab, page, revision, filters, productId: historyProduct?.id, canHistory });
  const list = listData.key === listKey ? listData : { items: [], loading: true, hasMore: false, error: '' };

  useEffect(() => {
    let active = true;
    setLoadingCategories(true);
    setCategoryError('');
    async function load() {
      try {
        let nextPage = 1;
        const map = new Map();
        while (active) {
          const result = await produtoService.listCategories({ status: 'ALL', page: nextPage });
          for (const category of result.categories) map.set(category.id, category);
          if (!result.hasMore) break;
          nextPage += 1;
        }
        if (active) setCategories([...map.values()]);
      } catch (err) {
        if (active) setCategoryError(financialError(err, 'Não foi possível carregar categorias.'));
      } finally { if (active) setLoadingCategories(false); }
    }
    load();
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    let active = true;
    setPolicyError('');
    setPolicy(null);
    produtoService.getPolicy().then(result => {
      if (active) setPolicy(result.policy);
    }).catch(err => {
      if (active) { setPolicy(null); setPolicyError(financialError(err, 'Não foi possível consultar a política de estoque.')); }
    });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    let active = true;
    setList({ key: listKey, items: [], loading: true, hasMore: false, error: '' });
    const key = tab === 'products' ? 'products' : tab === 'categories' ? 'categories' : 'movements';
    const request = tab === 'products'
      ? produtoService.list({ ...filters, page })
      : tab === 'categories'
        ? produtoService.listCategories({ page, status: 'ALL' })
        : canHistory
          ? produtoService.listMovements({ page, productId: historyProduct?.id })
          : Promise.reject(new Error('Acesso negado'));
    request.then(result => {
      if (active) setList({ key: listKey, items: result[key], loading: false, hasMore: result.hasMore, error: '' });
    }).catch(err => {
      if (active) setList({ key: listKey, items: [], loading: false, hasMore: false, error: financialError(err, 'Não foi possível carregar os registros.') });
    });
    return () => { active = false; };
  }, [tab, page, revision, filters, historyProduct, canHistory, listKey]);

  function refresh(resetPage = false) {
    if (resetPage) setPage(1);
    setRevision(value => value + 1);
  }
  function switchTab(next, product = null) {
    setPage(1);
    setHistoryProduct(product);
    setTab(next);
    setError('');
  }
  function open(kind, item = null) {
    if (blocked) return;
    setSelected(item);
    setModal(kind);
    setError('');
    setFeedback('');
  }
  function close() {
    if (submitting.current) return;
    setModal(null);
    setSelected(null);
    setError('');
  }
  function clearPending() {
    sessionStorage.removeItem(storageKey(user));
    setPending(null);
  }
  async function execute(action, operation = null, resumed = false) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      if (operation) {
        // Persistir o pedido antes de qualquer envio, com a mesma chave e dados.
        sessionStorage.setItem(storageKey(user), JSON.stringify(operation));
        setPending(operation);
      }
      let result;
      try {
        result = await action();
      } catch (err) {
        const definitive = [400, 403, 404, 409, 422].includes(err.status);
        if (operation) {
          if (definitive && !resumed) clearPending();
          else setModal(null);
        }
        setError(financialError(err, operation && (!definitive || resumed)
          ? 'Resultado não confirmado. Retome a operação com a mesma chave.'
          : 'Não foi possível concluir. Atualize a consulta antes de tentar novamente.'));
        refresh();
        return;
      }
      if (operation) clearPending();
      setModal(null);
      setSelected(null);
      const product = result?.product;
      setFeedback(product?.negativeStock
        ? 'Operação registrada. Atenção: o produto está com estoque negativo.'
        : 'Operação realizada com sucesso.');
      refresh(true);
    } catch {
      setModal(null);
      setError('Não foi possível salvar ou remover a operação recuperável. Confira o histórico antes de reenviar.');
      refresh();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  function send(operation, resumed = false) {
    if (operation.kind === 'create' && !canCreate) return;
    if (operation.kind === 'move' && !canStock) return;
    return execute(() => operation.kind === 'create'
      ? produtoService.create(operation.data, csrf)
      : produtoService.move(operation.id, operation.data, csrf), operation, resumed);
  }
  function save(data) {
    if (blocked) return;
    if (modal === 'product') {
      if (selected && canEdit) return execute(() => produtoService.update(selected.id, data, csrf));
      if (!selected && canCreate) return send({ kind: 'create', data: { ...data, operationKey: crypto.randomUUID() } });
    } else if (modal === 'category' && canCategories) {
      return execute(() => selected ? produtoService.updateCategory(selected.id, data, csrf) : produtoService.createCategory(data, csrf));
    } else if (modal === 'movement' && canStock) {
      return send({ kind: 'move', id: selected.id, data: { ...data, operationKey: crypto.randomUUID() } });
    } else if (modal === 'policy' && canPolicy) {
      return execute(() => produtoService.setPolicy(data, csrf));
    }
  }

  return (
    <div className="stock-page">
      <div className="receivables-tabs stock-tabs">
        <button type="button" className={tab === 'products' ? 'active' : ''} aria-pressed={tab === 'products'} onClick={() => switchTab('products')}>Produtos</button>
        <button type="button" className={tab === 'categories' ? 'active' : ''} aria-pressed={tab === 'categories'} onClick={() => switchTab('categories')}>Categorias</button>
        {canHistory && <button type="button" className={tab === 'movements' ? 'active' : ''} aria-pressed={tab === 'movements'} onClick={() => switchTab('movements')}>Movimentações</button>}
      </div>

      {pending && (
        <div className="stock-pending" role="status">
          <div><strong>Operação aguardando confirmação</strong><p>Reenvie a mesma operação para evitar duplicidade.</p></div>
          <button type="button" disabled={busy || (pending.kind === 'create' ? !canCreate : !canStock)} onClick={() => send(pending, true)}>
            {busy ? 'Confirmando...' : 'Retomar operação'}
          </button>
        </div>
      )}
      {feedback && <p className="financial-feedback success" role="status">{feedback}</p>}
      {!modal && <ErrorMessage error={error}/>}
      <div className="stock-toolbar">
        {canPolicy && tab === 'products' && <button className="secondary" type="button" disabled={blocked || !policy} onClick={() => open('policy')}><Settings2 size={17}/> Política de estoque</button>}
        <button className="secondary" type="button" disabled={busy} onClick={() => refresh()}><RefreshCw size={17}/> Atualizar</button>
        {tab === 'products' && canCreate && <button type="button" disabled={blocked} onClick={() => open('product')}><Plus size={17}/> Novo produto</button>}
        {tab === 'categories' && canCategories && <button type="button" disabled={blocked} onClick={() => open('category')}><Plus size={17}/> Nova categoria</button>}
      </div>
      {tab === 'products' && (
        <>
          {policyError && <ErrorMessage error={policyError}/>}
          <form className="stock-filters stock-filters-compact" onSubmit={event => {
            event.preventDefault();
            setPage(1);
            setFilters({ ...draft });
            setFiltersOpen(false);
          }}>
            <div className="stock-filter-bar">
              <label className="stock-search-field">Buscar produto
                <input value={draft.search} onChange={event => setDraft(current => ({...current, search: event.target.value}))} placeholder="Nome ou categoria" maxLength={150}/>
              </label>
              <div className="stock-filter-actions">
                <button type="submit"><Search size={16}/> Buscar</button>
                <button type="button" className="secondary stock-filter-toggle" aria-expanded={filtersOpen} aria-controls="stock-filter-options" onClick={() => setFiltersOpen(open => !open)}>
                  <Settings2 size={16}/> Filtros{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                </button>
                <button type="button" className="secondary" onClick={() => {
                  setDraft(filtersInitial);
                  setFilters(filtersInitial);
                  setPage(1);
                  setFiltersOpen(false);
                }}>Limpar</button>
              </div>
            </div>
            <div id="stock-filter-options" className="stock-filter-options" hidden={!filtersOpen}>
              <label>Categoria
                <select value={draft.categoryId} onChange={event => setDraft(current => ({...current, categoryId: event.target.value}))} disabled={loadingCategories || Boolean(categoryError)}>
                  <option value="">Todas</option>
                  {categories.map(category => <option value={category.id} key={category.id}>{category.name}</option>)}
                </select>
              </label>
              <label>Situação
                <select value={draft.status} onChange={event => setDraft(current => ({...current, status: event.target.value}))}>
                  <option value="ALL">Todos</option><option value="ACTIVE">Ativos</option><option value="INACTIVE">Inativos</option>
                </select>
              </label>
              <label>Estoque
                <select value={draft.stock} onChange={event => setDraft(current => ({...current, stock: event.target.value}))}>
                  <option value="ALL">Todos</option><option value="LOW">Baixo ou zerado</option><option value="NEGATIVE">Negativo</option>
                </select>
              </label>
            </div>
            {activeFilterCount > 0 && !filtersOpen && (
              <div className="stock-applied-filters" role="status">
                {filters.categoryId && <span>{categories.find(category => category.id === filters.categoryId)?.name || 'Categoria selecionada'}</span>}
                {filters.status !== 'ACTIVE' && <span>{filters.status === 'INACTIVE' ? 'Inativos' : 'Ativos e inativos'}</span>}
                {filters.stock !== 'ALL' && <span>{filters.stock === 'LOW' ? 'Estoque baixo ou zerado' : 'Estoque negativo'}</span>}
              </div>
            )}
          </form>
          {categoryError && <ErrorMessage error={categoryError}/>}
        </>
      )}

      {tab === 'movements' && historyProduct && (
        <div className="stock-history-filter">
          <strong>Movimentações de {historyProduct.name}</strong>
          <button className="secondary" type="button" onClick={() => {setHistoryProduct(null);setPage(1);}}>Ver todas</button>
        </div>
      )}
      <div className="stock-table-card">
        {list.loading && <p className="stock-empty">Carregando...</p>}
        {!list.loading && <ErrorMessage error={list.error}/>}
        {!list.loading && !list.error && !list.items.length && <p className="stock-empty">{tab === 'products' ? 'Nenhum produto encontrado.' : tab === 'categories' ? 'Nenhuma categoria encontrada.' : 'Nenhuma movimentação encontrada.'}</p>}

        {list.items.length > 0 && tab === 'products' && (
          <table className="stock-table">
            <thead><tr><th>Produto</th><th>Preço de venda</th><th>Estoque atual</th><th>Estoque mínimo</th><th>Situação</th><th>Ações</th></tr></thead>
            <tbody>{list.items.map(product => (
              <tr key={product.id}>
                <td data-label="Produto"><strong>{product.name}</strong><small>{product.category?.name} · {product.unit}</small>{product.description && <small>{product.description}</small>}</td>
                <td data-label="Preço de venda"><strong>{formatCurrency(product.salePrice)}</strong></td>
                <td data-label="Estoque atual"><strong className={product.negativeStock ? 'stock-negative' : ''}>{formatQuantity(product.stockQuantity)} {product.unit}</strong><StockStatus product={product}/></td>
                <td data-label="Estoque mínimo">{formatQuantity(product.minimumStock)} {product.unit}</td>
                <td data-label="Situação"><Status active={product.active}/></td>
                <td data-label="Ações"><div className="stock-row-actions">
                  {canStock && <button type="button" disabled={blocked || !policy} onClick={() => open('movement', product)}><ArrowLeftRight size={15}/> Movimentar</button>}
                  {canEdit && <button type="button" className="secondary" disabled={blocked} onClick={() => open('product', product)}><Pencil size={15}/> Editar</button>}
                  {canHistory && <button type="button" className="secondary" onClick={() => switchTab('movements', product)}><History size={15}/> Histórico</button>}
                  {!canStock && !canEdit && !canHistory && '—'}
                </div></td>
              </tr>
            ))}</tbody>
          </table>
        )}

        {list.items.length > 0 && tab === 'categories' && (
          <table className="stock-table stock-category-table">
            <thead><tr><th>Categoria</th><th>Situação</th><th>Ações</th></tr></thead>
            <tbody>{list.items.map(category => (
              <tr key={category.id}>
                <td data-label="Categoria"><strong>{category.name}</strong></td>
                <td data-label="Situação"><Status active={category.active} feminine/></td>
                <td data-label="Ações">{canCategories ? <button className="secondary" type="button" disabled={blocked} onClick={() => open('category', category)}><Pencil size={15}/> Editar</button> : '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        )}

        {list.items.length > 0 && tab === 'movements' && (
          <table className="stock-table">
            <thead><tr><th>Produto</th><th>Data e hora</th><th>Movimentação</th><th>Quantidade</th><th>Operador</th><th>Observação</th></tr></thead>
            <tbody>{list.items.map(movement => (
              <tr key={movement.id}>
                <td data-label="Produto"><strong>{movement.product?.name || '—'}</strong></td>
                <td data-label="Data e hora">{formatDateTime(movement.createdAt)}</td>
                <td data-label="Movimentação">{movementLabels[movement.kind] || movement.kind}</td>
                <td data-label="Quantidade"><strong className={stockMilli(movement.quantity) < 0n ? 'stock-negative' : 'stock-positive'}>{stockMilli(movement.quantity) > 0n ? '+' : ''}{formatQuantity(movement.quantity)} {movement.product?.unit}</strong></td>
                <td data-label="Operador">{movement.actor?.name || '—'}</td>
                <td data-label="Observação">{movement.reason || '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        )}

        <PaginacaoLista page={page} hasMore={list.hasMore} loading={list.loading} onPageChange={setPage}/>
      </div>

      {modal === 'product' && <ProductForm key={selected?.id || 'new'} product={selected} categories={categories} loadingCategories={loadingCategories} categoryError={categoryError} canAdjust={canStock} busy={busy} error={error} onSave={save} onClose={close}/>}
      {modal === 'category' && <CategoryForm key={selected?.id || 'new'} category={selected} busy={busy} error={error} onSave={save} onClose={close}/>}
      {modal === 'movement' && selected && <MovementForm key={selected.id} product={selected} policy={policy} busy={busy} error={error} onSave={save} onClose={close}/>}
      {modal === 'policy' && policy && <PolicyForm policy={policy} busy={busy} error={error} onSave={save} onClose={close}/>}
    </div>
  );
}
