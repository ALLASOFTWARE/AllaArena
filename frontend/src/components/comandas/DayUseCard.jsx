import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import service from '../../services/comandaService.js';
import { formatCurrency, financialError, todayCivil } from '../../utils/financeiro.js';
import { stockMilli } from '../../utils/estoque.js';
import { saleCents, saleDecimal, stepSaleQuantity } from '../../utils/comandas.js';
import { dayUseInput } from '../../utils/dayUse.js';

export default function DayUseCard({ busy, items, permissions, standalone = false, onAdd }) {
  const [settings, setSettings] = useState(null);
  const [failure, setFailure] = useState('');
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState(false);
  const [more, setMore] = useState(false);
  const [quantity, setQuantity] = useState('1');
  const [date, setDate] = useState(todayCivil);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [price, setPrice] = useState('');
  const [error, setError] = useState('');
  const launched = useRef(false);

  useEffect(() => {
    let active = true;
    setFailure('');
    service.dayUseSettings()
      .then(result => { if (active) setSettings(result.settings); })
      .catch(err => { if (active) setFailure(financialError(err)); });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    if (busy || !launched.current) return;
    launched.current = false;
    setRevision(r => r + 1);
  }, [busy]);

  if (failure) return <div className="sale-day-use-empty" role="alert">Day Use: {failure}{' '}
    <button type="button" className="secondary" onClick={() => setRevision(r => r + 1)}>Tentar de novo</button></div>;
  if (!settings) return null;
  if (settings.price === null) return permissions.configure
    ? <div className="sale-day-use-empty">O Day Use ainda não tem preço. <Link to="/configuracoes">Definir preço</Link></div>
    : standalone ? <div className="sale-day-use-empty">O Day Use ainda não tem preço. Peça a quem administra a arena para definir.</div> : null;

  const added = items.filter(item => item.itemKind === 'DAY_USE')
    .reduce((sum, item) => sum + stockMilli(item.quantity) / 1000n, 0n);

  function build() {
    return dayUseInput(more
      ? { quantity, date, start, end, price: permissions.price ? price : '' }
      : { quantity, date: todayCivil() }, settings);
  }

  // Após um lançamento recusado, o preço pode ter mudado: consulta de novo.
  function add(data) {
    launched.current = true;
    onAdd(data);
  }

  let subtotal = null;
  try {
    const data = build();
    subtotal = saleDecimal(saleCents(data.unitPrice) * stockMilli(data.quantity) / 1000n);
  } catch { /* preenchimento incompleto */ }

  function reset() {
    setSelected(false); setMore(false); setQuantity('1'); setDate(todayCivil());
    setStart(''); setEnd(''); setPrice(''); setError('');
  }

  function submit(event) {
    event.preventDefault();
    if (busy) return;
    try { add(build()); reset(); } catch (err) { setError(err.message); }
  }

  function step(delta) {
    try { setQuantity(stepSaleQuantity(quantity, delta)); setError(''); } catch (err) { setError(err.message); }
  }

  return <div className={'sale-catalog-entry sale-day-use' + (selected ? ' selected' : '')}>
    <button type="button" disabled={busy} aria-expanded={selected}
      className={'sale-product-button' + (selected ? ' selected' : '')}
      onClick={() => (selected ? reset() : setSelected(true))}>
      <strong className="sale-product-name">Day Use</strong>
      <span className="sale-product-price">{formatCurrency(settings.price)}</span>
      <small>Por pessoa</small>
      {added > 0n && <span className="sale-product-added">{String(added)} na conta</span>}
    </button>
    {!selected && <button type="button" className="sale-product-quick" disabled={busy}
      aria-label="Adicionar Day Use para 1 pessoa, hoje" title="Adicionar 1 pessoa"
      onClick={() => add(dayUseInput({ quantity: '1', date: todayCivil() }, settings))}><Plus size={20} /></button>}
    {selected && <form className="sale-catalog-quantity" onSubmit={submit}>
      <label htmlFor="day-use-people">Pessoas</label>
      <div className="sale-quantity-line">
        <button type="button" className="secondary" aria-label="Diminuir pessoas" disabled={busy} onClick={() => step(-1)}>−</button>
        <input id="day-use-people" inputMode="numeric" required value={quantity} disabled={busy}
          onChange={event => { setQuantity(event.target.value); setError(''); }} />
        <button type="button" className="secondary" aria-label="Aumentar pessoas" disabled={busy} onClick={() => step(1)}>+</button>
        <strong className="sale-quantity-subtotal">{subtotal !== null ? formatCurrency(subtotal) : '—'}</strong>
      </div>
      {!more ? <button type="button" className="sale-day-use-more" disabled={busy} onClick={() => setMore(true)}>
        {permissions.price ? 'Mudar data, horário ou preço' : 'Mudar data ou horário'}</button>
        : <div className="sale-day-use-options">
          <label>Data<input type="date" required value={date} disabled={busy} onChange={event => setDate(event.target.value)} /></label>
          <label>Início (opcional)<input type="time" value={start} disabled={busy} onChange={event => setStart(event.target.value)} /></label>
          <label>Fim (opcional)<input type="time" value={end} disabled={busy} onChange={event => setEnd(event.target.value)} /></label>
          {permissions.price && <label>Preço por pessoa<input inputMode="decimal" value={price} disabled={busy}
            placeholder={settings.price.replace('.', ',')} onChange={event => setPrice(event.target.value)} /></label>}
        </div>}
      {error && <p role="alert" className="financial-feedback error">{error}</p>}
      <button type="submit" disabled={busy}><Plus size={16} /> Adicionar</button>
    </form>}
  </div>;
}
