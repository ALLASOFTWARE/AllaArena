import React, { useEffect, useState } from 'react';
import Modal from '../Modal.jsx';
import CampoInput from '../CampoInput.jsx';
import service from '../../services/comandaService.js';
import { formatCurrency, financialError } from '../../utils/financeiro.js';
import { saleCents, saleDecimal } from '../../utils/comandas.js';

export default function DayUsePreco({ csrf }) {
  const [settings, setSettings] = useState(null);
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function load() {
    setError('');
    return service.dayUseSettings()
      .then(result => setSettings(result.settings))
      .catch(err => setError(financialError(err)));
  }
  useEffect(() => { load(); }, []);

  async function save(next) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const value = next === null ? null : saleDecimal(saleCents(next, false));
      const result = await service.updateDayUseSettings({ price: value, expectedVersion: settings.version }, csrf);
      setSettings(result.settings); setOpen(false);
    } catch (err) {
      setError(err.status ? financialError(err) : err.message);
      // Outra pessoa mudou o preço: busca a versão atual para permitir salvar de novo.
      if (err.status === 409) service.dayUseSettings().then(result => setSettings(result.settings)).catch(() => {});
    } finally { setBusy(false); }
  }

  return <section>
    <h2>Day Use</h2>
    {settings && <p><strong>Preço por pessoa:</strong> {settings.price === null ? 'não definido, o Day Use não aparece nas comandas' : formatCurrency(settings.price)}</p>}
    {!open && error && <p role="alert">{error} <button type="button" className="secondary" onClick={load}>Tentar de novo</button></p>}
    {settings && <button type="button" className="secondary" onClick={() => { setPrice(settings.price?.replace('.', ',') ?? ''); setError(''); setOpen(true); }}>
      {settings.price === null ? 'Definir preço' : 'Alterar preço'}</button>}
    {open && <Modal title="Preço do Day Use" busy={busy} onClose={() => setOpen(false)}>
      <form onSubmit={event => { event.preventDefault(); save(price); }}>
        <CampoInput label="Preço por pessoa (R$)" required inputMode="decimal" value={price} disabled={busy} onChange={event => setPrice(event.target.value)} />
        <p>Vale para os próximos lançamentos. O que já está nas comandas não muda.</p>
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Salvando...' : 'Salvar preço'}</button>
        {settings.price !== null && <button type="button" className="secondary" disabled={busy} onClick={() => save(null)}>Deixar de oferecer Day Use</button>}
      </form>
    </Modal>}
  </section>;
}
