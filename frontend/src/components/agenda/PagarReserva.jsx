import React,{useState} from 'react';
import AgendaModal from './AgendaModal.jsx';
import ClienteSearchSelect from '../ClienteSearchSelect.jsx';
import service from '../../services/agendaService.js';
import {formatCurrency,paymentMethodLabel} from '../../utils/financeiro.js';
import {saleCents,saleDecimal} from '../../utils/comandas.js';

export default function PagarReserva({
  reservation:r,csrf,canReceive,canReadClients,...props
}) {
  const [client,setClient]=useState(null);
  const [mode,setMode]=useState(canReceive?'full':'later');

  async function save(form) {
    const clientId=r.clientId||client?.id;

    if(!clientId)
      throw new Error('Selecione um cliente cadastrado.');

    const total=saleCents(r.amount,false);
    const paid=mode==='full'?total:
      mode==='partial'?saleCents(form.get('amount'),false):0n;

    if(mode==='partial'&&paid>=total)
      throw new Error('O pagamento parcial deve ser menor que o total.');

    return service.bill(r.id,{
      expectedVersion:r.version,
      clientId,
      fiado:paid<total,
      payment:paid>0n?{
        method:form.get('method'),
        amount:saleDecimal(paid),
      }:null,
    },csrf);
  }

  return <AgendaModal {...props} title="Cobrar reserva"
    action={save} label="Confirmar cobrança">
    <div className="agenda-total">
      <span>Total da reserva</span>
      <strong>{formatCurrency(r.amount)}</strong>
    </div>
    {r.clientId?<p>Cliente: <strong>{r.name}</strong></p>:
      canReadClients?<ClienteSearchSelect value={client}
        onChange={setClient}/>:
        <p>É necessário vincular um cliente cadastrado.</p>}
    <label>Pagamento
      <select value={mode} onChange={e=>setMode(e.target.value)}>
        {canReceive&&<>
          <option value="full">Receber integralmente</option>
          <option value="partial">Receber parcialmente</option>
        </>}
        <option value="later">Lançar para receber depois</option>
      </select>
    </label>
    {mode!=='later'&&<label>Forma de pagamento
      <select name="method" required>
        {Object.entries(paymentMethodLabel).map(([k,v])=>
          <option key={k} value={k}>{v}</option>)}
      </select>
    </label>}
    {mode==='partial'&&<label>Valor recebido (R$)
      <input name="amount" required inputMode="decimal"/>
    </label>}
    {mode!=='full'&&<p>O saldo ficará em contas a receber.</p>}
  </AgendaModal>;
}
