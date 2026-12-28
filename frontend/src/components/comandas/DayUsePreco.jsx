import React, { useEffect, useState } from 'react';
import Modal from '../Modal.jsx';
import CampoInput from '../CampoInput.jsx';
import LinhaConfiguracao from '../configuracoes/LinhaConfiguracao.jsx';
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

  const undefinedPrice = settings?.price === null;

  return <div className="settings-block" role="group" aria-label="Day Use">
    <h2>Day Use</h2>
    <dl>
      <LinhaConfiguracao
        label="Preço por pessoa"
        value={settings ? (undefinedPrice ? 'Não definido' : formatCurrency(settings.price)) : error ? 'Não carregou' : 'Carregando...'}
        help={undefinedPrice ? 'Sem preço, o Day Use não aparece nas comandas.' : undefined}
        action={settings
          ? <button type="button" className="secondary" aria-label={undefinedPrice ? 'Definir preço do Day Use' : 'Alterar preço do Day Use'} onClick={() => { setPrice(settings.price?.replace('.', ',') ?? ''); setError(''); setOpen(true); }}>{undefinedPrice ? 'Definir' : 'Alterar'}</button>
          : error && <button type="button" className="secondary" onClick={load}>Tentar de novo</button>}
      />
    </dl>
    {!open && error && <p className="financial-feedback error" role="alert">{error}</p>}
    {open && <Modal title="Preço do Day Use" size="small" busy={busy} onClose={() => { setError(''); setOpen(false); }}>
      <form className="settings-form" onSubmit={event => { event.preventDefault(); save(price); }}>
        <CampoInput label="Preço por pessoa (R$)" required inputMode="decimal" value={price} disabled={busy} onChange={event => setPrice(event.target.value)} />
        <p>Vale para os próximos lançamentos. O que já está nas comandas não muda.</p>
        {error && <p className="financial-feedback error" role="alert">{error}</p>}
        <div className="financial-actions">
          {settings.price !== null && <button type="button" className="secondary" disabled={busy} onClick={() => save(null)}>Deixar de oferecer Day Use</button>}
          <button type="submit" disabled={busy}>{busy ? 'Salvando...' : 'Salvar preço'}</button>
        </div>
      </form>
    </Modal>}
  </div>;
}
