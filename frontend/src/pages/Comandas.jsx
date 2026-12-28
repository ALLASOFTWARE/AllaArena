import {useSearchParams} from 'react-router-dom';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Plus,Search,RefreshCw,ArrowLeft,ShoppingBag,ReceiptText,LayoutGrid,Pencil,Trash2,Check,AlertCircle,SlidersHorizontal,RotateCcw,Undo2,ArrowLeftRight,Tag,Minus,X,Users,Banknote,QrCode,CreditCard,ChevronDown} from 'lucide-react';
import Modal from '../components/Modal.jsx';
import PaginacaoLista from '../components/PaginacaoLista.jsx';
import service from '../services/comandaService.js';
import productService from '../services/produtoService.js';
import {hasPermission} from '../utils/permissoes.js';
import {formatCurrency,formatDateTime,financialError,paymentMethodLabel} from '../utils/financeiro.js';
import {stockQuantity,formatQuantity,stockMilli,stockDecimal} from '../utils/estoque.js';
import {saleQuantityInput,stepSaleQuantity,saleCents,saleDecimal,equalSplit,checkoutData,checkoutDiscount,transferPreview,openingParticipant,rentalCheckoutData} from '../utils/comandas.js';
import DayUseCard from '../components/comandas/DayUseCard.jsx';
import {dayUseDetails,dayUseLine,unitLabel,wholePeople} from '../utils/dayUse.js';
import '../components/financeiro/financeiro.css';
import './Comandas.css';

const statusLabels={OPEN:'Aberta',CLOSED:'Fechada',CANCELED:'Cancelada',REVERSED:'Estornada',REOPENED:'Reaberta'};
const inputMoney=v=>String(v??'').replace('.',',');
const displayCents=v=>{try{return formatCurrency(saleDecimal(v));}catch{return 'Valor excedido';}};
function cashChange(payment) {
  try {
    const difference=saleCents(payment.tenderedAmount||payment.amount)-saleCents(payment.amount);
    return difference>=0n?displayCents(difference):'Valor entregue insuficiente';
  } catch { return '—'; }
}
const pendingKey=user=>'alla-sales-pending:'+user.arena.id+':'+user.id;
function readPending(user){
  try {
    const v=JSON.parse(sessionStorage.getItem(pendingKey(user)));
    if(v?.data?.operationKey&&['open','add','dayUse','close','cancel','correct','transfer'].includes(v.kind)) return v;
  }catch{/* envio exige armazenamento */}
  return null;
}
function ErrorMessage({error}){return error?<p className="financial-feedback error" role="alert">{error}</p>:null;}
function Status({value}){return <span className={'sale-badge '+value.toLowerCase()}>{statusLabels[value]||value}</span>;}
function orderStatus(order){return order.correction?(order.correction.kind==='REOPEN'?'REOPENED':'REVERSED'):order.status;}
function Actions({busy,onClose,label='Salvar',disabled=false}){
  return <div className="sale-actions"><button type="button" className="secondary" disabled={busy} onClick={onClose}>Cancelar</button><button type="submit" disabled={busy||disabled}>{busy?'Processando...':label}</button></div>;
}
function StockWarnings({order}){
  const warnings=order.stockWarnings||[];
  if(!warnings.length) return null;
  return <div className="sale-warning" role="status"><AlertCircle size={19}/><div><strong>{warnings.some(w=>w.blocked)?'Estoque insuficiente. Saída bloqueada pela política.':'Atenção: estoque ficará negativo.'}</strong><ul>{warnings.map(w=><li key={w.productId}>{w.name}: saldo previsto {formatQuantity(w.stockQuantity)}</li>)}</ul></div></div>;
}
function useSearch(load,key,enabled=true) {
  const [draft,setDraft]=useState('');
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(1);
  const [result,setResult]=useState({items:[],hasMore:false,loading:true,error:''});
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    if(!enabled) return;
    let active=true;
    setResult({items:[],hasMore:false,loading:true,error:''});
    load({search,page}).then(data=>{if(active)setResult({items:data[key],hasMore:data.hasMore,loading:false,error:''});}).catch(err=>{if(active)setResult({items:[],hasMore:false,loading:false,error:financialError(err)});});
    return()=>{active=false;};
  },[load,key,enabled,search,page,revision]);
  return {draft,setDraft,applied:search,page,setPage,...result,searchNow(){setPage(1);setSearch(draft);setRevision(r=>r+1);}};
}
function OpenForm({table,busy,error,onSave,onClose}){
  const [customer,setCustomer]=useState({clientId:null,clientName:'',name:''});
  const [note,setNote]=useState('');
  const [selectedTable,setSelectedTable]=useState(table??null);
  const tables=useSearch(service.tables,'tables');
  const options=tables.items.filter(item=>item.active||item.id===selectedTable?.id);
  const current=options.find(item=>item.id===selectedTable?.id);
  const unavailable=Boolean(current&&(!current.active||current.order));
  return <Modal title="Nova comanda" busy={busy} onClose={onClose}><form className="sale-form" onSubmit={e=>{e.preventDefault();if(!busy&&!unavailable)onSave({name:customer.clientId?null:customer.name.trim()||null,...(customer.clientId?{clientId:customer.clientId}:{}),note:note.trim()||null,tableId:selectedTable?.id||null,kind:'TAB'});}}>
    <label>Mesa (opcional)
      <select value={selectedTable?.id||''} disabled={busy} onChange={e=>setSelectedTable(options.find(item=>item.id===e.target.value)??null)}>
        <option value="">Sem mesa</option>
        {selectedTable&&!current&&<option value={selectedTable.id}>{selectedTable.name}</option>}
        {options.map(item=><option key={item.id} value={item.id} disabled={!item.active||Boolean(item.order)}>{item.name}{!item.active?' — Inativa':item.order?' — Ocupada':' — Livre'}</option>)}
      </select>
    </label>
    {tables.loading&&<p className="sale-note" role="status">Carregando mesas...</p>}
    {tables.error&&<ErrorMessage error={tables.error}/>}
    {unavailable&&<p className="financial-feedback error" role="alert">A mesa selecionada não está livre. Escolha outra ou continue sem mesa.</p>}
    {!tables.loading&&!tables.error&&!options.length&&<p className="sale-note">Nenhuma mesa ativa nesta página. Você pode cadastrar mesas na aba Mesas.</p>}
    {!tables.loading&&!tables.error&&options.length>0&&!options.some(item=>item.active&&!item.order)&&<p className="sale-note">Nenhuma mesa livre nesta página.</p>}
    {(tables.hasMore||tables.page>1)&&<PaginacaoLista page={tables.page} hasMore={tables.hasMore} loading={busy||tables.loading} onPageChange={tables.setPage}/>}
    {(tables.error||error||unavailable)&&<button type="button" className="secondary" disabled={busy||tables.loading} onClick={tables.searchNow}><RefreshCw size={16}/> Atualizar mesas</button>}
    <div className="sale-opening-customer">
      <strong>Cliente ou identificação (opcional)</strong>
      <ClientPicker share={customer} onChange={patch=>setCustomer(prev=>({...prev,...patch}))} disabled={busy} opening/>
      <p className="sale-note">Pode abrir sem cliente. A identificação escolhida aparecerá no fechamento.</p>
    </div>
    <label>Observações (opcional)<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={500} rows={2}/></label>
    <ErrorMessage error={error}/><Actions busy={busy} disabled={unavailable} onClose={onClose} label="Abrir comanda"/>
  </form></Modal>;
}
function TableForm({table,busy,error,onSave,onClose}){
  const [name,setName]=useState(table?.name||'');
  const [active,setActive]=useState(table?.active??true);
  return <Modal title={table?'Editar mesa':'Nova mesa'} busy={busy} onClose={onClose}><form className="sale-form" onSubmit={e=>{e.preventDefault();if(name.trim())onSave(table?{name:name.trim(),active,expectedUpdatedAt:table.updatedAt}:{name:name.trim()});}}>
    <label>Identificação da mesa<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: Mesa 1"/></label>
    {table&&<label>Situação<select value={active?'ACTIVE':'INACTIVE'} onChange={e=>setActive(e.target.value==='ACTIVE')}><option value="ACTIVE">Ativa</option><option value="INACTIVE">Inativa</option></select></label>}
    <ErrorMessage error={error}/><Actions busy={busy} onClose={onClose}/>
  </form></Modal>;
}
// Pesquisa enquanto a pessoa digita, sem exigir o botão Buscar.
function useLiveSearch(value,applied,apply){
  const latest=useRef(apply);
  latest.current=apply;
  useEffect(()=>{
    if(value===applied)return;
    const timer=setTimeout(()=>latest.current(value),350);
    return()=>clearTimeout(timer);
  },[value,applied]);
}
// Itens vendidos por peso ou volume exigem quantidade digitada.
const measuredUnit=unit=>/^(KG|G|L|ML|M|CM)$/i.test(unit||'');
function useCategories(){
  const [categories,setCategories]=useState([]);
  useEffect(()=>{
    let active=true;
    productService.listCategories({status:'ACTIVE',page:1})
      .then(r=>{if(active)setCategories(r.categories??[]);})
      .catch(()=>{/* sem categorias, a busca continua disponível */});
    return()=>{active=false;};
  },[]);
  return categories;
}
function Catalog({busy,items,products,dayUse,onAdd,onAddDayUse}){
  return <section className="sale-panel sale-catalog-panel">
    <h3>Adicionar à conta</h3>
    {products?<ProductCatalog busy={busy} items={items} dayUse={dayUse} onAdd={onAdd} onAddDayUse={onAddDayUse}/>
      :<div className="sale-catalog"><DayUseCard busy={busy} items={items} permissions={dayUse} standalone onAdd={onAddDayUse}/></div>}
  </section>;
}
function ProductCatalog({busy,items,dayUse,onAdd,onAddDayUse}){
  const categories=useCategories();
  const [categoryId,setCategoryId]=useState('');
  const load=useCallback(params=>categoryId
    ?productService.list({...params,categoryId,status:'ACTIVE'})
    :service.products(params),[categoryId]);
  const search=useSearch(load,'products');
  useLiveSearch(search.draft,search.applied,()=>{setProduct(null);search.searchNow();});
  const [product,setProduct]=useState(null);
  const [quantity,setQuantity]=useState('1');
  const [error,setError]=useState('');

  function stepQuantity(delta){
    try {
      setQuantity(stepSaleQuantity(quantity,delta));
      setError('');
    }catch(err){
      setError(err.message);
    }
  }

  function addProduct(event,p){
    event.preventDefault();
    if(busy)return;

    try{
      onAdd(p,stockQuantity(saleQuantityInput(quantity),{allowZero:false}));
      setProduct(null);
      setError('');
    }catch(err){
      setError(err.message);
    }
  }

  let subtotal=null;

  if(product){
    try{
      subtotal=saleDecimal(
        (saleCents(product.salePrice)*
          stockMilli(stockQuantity(saleQuantityInput(quantity),{allowZero:false}))
          +500n)/1000n
      );
    }catch{/* quantidade ainda incompleta */}
  }

  const inOrder=id=>{
    const total=items.filter(i=>i.productId===id).reduce((sum,i)=>sum+stockMilli(i.quantity),0n);
    return total>0n?formatQuantity(stockDecimal(total)):null;
  };

  function selectCategory(id){
    setProduct(null);
    search.setPage(1);
    setCategoryId(id);
  }

  const term=search.applied.trim().toLowerCase();
  const showDayUse=!categoryId&&(!term||'dayuse'.includes(term.replace(/[\s-]/g,'')));

  return <>

    <form className="sale-search" role="search" onSubmit={e=>{
      e.preventDefault();
      setProduct(null);
      search.searchNow();
    }}>
      <div className="sale-search-field">
        <Search size={18} aria-hidden="true"/>
        <input type="search" aria-label="Buscar produto"
          value={search.draft}
          onChange={e=>search.setDraft(e.target.value)}
          placeholder="Buscar produto"
          enterKeyHint="search"
          maxLength={120}/>
      </div>
    </form>

    {categories.length>1&&<div className="sale-categories" role="group" aria-label="Categorias">
      {[{id:'',name:'Todos'},...categories].map(c=>
        <button type="button" key={c.id||'all'} aria-pressed={categoryId===c.id}
          onClick={()=>selectCategory(c.id)}>{c.name}</button>)}
    </div>}

    <ErrorMessage error={search.error}/>

    <div className="sale-catalog">
      {showDayUse&&<DayUseCard busy={busy} items={items} permissions={dayUse} onAdd={onAddDayUse}/>}

      {search.loading&&<p>Carregando produtos...</p>}

      {!search.loading&&!search.error&&!search.items.length&&!(term&&showDayUse)&&
        <p>Nenhum produto disponível.</p>}

      {search.items.map(p=>{
        const selected=p.id===product?.id;

        const added=inOrder(p.id);

        return <div key={p.id}
          className={'sale-catalog-entry'+
            (selected?' selected':'')}>

          <button type="button" disabled={busy}
            aria-expanded={selected}
            className={'sale-product-button '+
              (selected?'selected':'')}
            onClick={()=>{
              setProduct(selected?null:p);
              setQuantity('1');
              setError('');
            }}>

            <strong className="sale-product-name">{p.name}</strong>
            <span className="sale-product-price">{formatCurrency(p.salePrice)}</span>
            <small className={p.negativeStock?'sale-danger':''}>
              Estoque: {formatQuantity(p.stockQuantity)} {p.unit}
            </small>
            {added&&<span className="sale-product-added">{added} na conta</span>}
          </button>

          {!selected&&!measuredUnit(p.unit)&&<button type="button"
            className="sale-product-quick" disabled={busy}
            aria-label={'Adicionar 1 '+p.name} title="Adicionar 1"
            onClick={()=>onAdd(p,'1.000')}><Plus size={20}/></button>}

          {selected&&<form className="sale-catalog-quantity"
            onSubmit={e=>addProduct(e,p)}>

            <label htmlFor={'quantity-'+p.id}>
              Quantidade ({p.unit})
            </label>

            <div className="sale-quantity-line">

              <button type="button" className="secondary"
                aria-label="Diminuir quantidade"
                disabled={busy}
                onClick={()=>stepQuantity(-1)}>−</button>

              <input id={'quantity-'+p.id}
                value={quantity}
                inputMode="decimal"
                disabled={busy}
                onChange={e=>{
                  setQuantity(e.target.value);
                  setError('');
                }}
                required/>

              <button type="button" className="secondary"
                aria-label="Aumentar quantidade"
                disabled={busy}
                onClick={()=>stepQuantity(1)}>+</button>

              <strong className="sale-quantity-subtotal">
                {subtotal!==null?formatCurrency(subtotal):'—'}
              </strong>

            </div>

            <ErrorMessage error={error}/>

            <button type="submit"
              disabled={busy||subtotal===null}>
              <Plus size={16}/> Adicionar
            </button>

          </form>}
        </div>;
      })}
    </div>

    {(search.hasMore||search.page>1)&&
      <PaginacaoLista
        page={search.page}
        hasMore={search.hasMore}
        loading={search.loading}
        onPageChange={page=>{
          setProduct(null);
          search.setPage(page);
        }}/>}

  </>;
}

function ClientPicker({share,onChange,disabled,opening=false,onlyRegistered=false,startExpanded=false}){
  const [expanded,setExpanded]=useState(onlyRegistered||startExpanded);
  const search=useSearch(service.clients,'clients',expanded&&!share.clientId);
  if(share.clientId)return <div className="sale-client-selected"><strong>{share.clientName}</strong><button type="button" className="secondary" disabled={disabled} onClick={()=>{onChange({clientId:null,clientName:'',fiado:false});setExpanded(false);}}>Alterar</button></div>;
  return <div className="sale-client-picker">
    {!onlyRegistered&&<label>{opening?'Nome avulso (opcional)':'Nome do participante (opcional)'}<input maxLength={opening?120:200} value={share.name} onChange={e=>onChange({name:e.target.value})} disabled={disabled} placeholder={opening?'Ex.: João ou Grupo do João':'Consumidor avulso'}/></label>}
    <button type="button" className="secondary" disabled={disabled} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Ocultar busca':opening?'Selecionar cliente cadastrado':'Vincular cliente cadastrado'}</button>
    {expanded&&<div className="sale-client-results">
      <div className="sale-search"><input aria-label="Buscar cliente por nome" value={search.draft} maxLength={120} onChange={e=>search.setDraft(e.target.value)} placeholder="Nome do cliente" onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();search.searchNow();}}}/><button type="button" className="secondary" onClick={search.searchNow}><Search size={16}/> Buscar</button></div>
      <ErrorMessage error={search.error}/>
      {search.loading?<p>Buscando...</p>:search.items.length?search.items.map(c=><button key={c.id} type="button" className="sale-client-option" disabled={disabled} onClick={()=>{onChange({clientId:c.id,clientName:c.name});setExpanded(false);}}>{c.name}</button>):<p>Nenhum cliente encontrado.</p>}
      <PaginacaoLista page={search.page} hasMore={search.hasMore} loading={search.loading} onPageChange={search.setPage}/>
    </div>}
  </div>;
}
const newPayment=(amount='')=>({key:crypto.randomUUID(),method:'',amount,tenderedAmount:''});
const newShare=(amount='',identity={})=>({key:crypto.randomUUID(),clientId:null,clientName:'',name:'',...identity,amount,fiado:false,payments:[newPayment(amount)]});

function RentalFields({order,draft,onChange,busy,canReceive,canFiado}){
  const rental=order.rental;
  if(!rental)return null;

  const balance=saleCents(rental.outstandingAmount);

  return <section className="sale-share sale-rental">
    <h3>Aluguel da quadra</h3>
    <div className="sale-checkout-summary">
      <div><span>Valor da reserva</span>
        <strong>{formatCurrency(rental.amount)}</strong></div>
      <div><span>Já recebido</span>
        <strong>{formatCurrency(rental.paidAmount)}</strong></div>
      <div><span>Saldo restante</span>
        <strong>{formatCurrency(rental.outstandingAmount)}</strong></div>
    </div>

    {balance===0n?<p className="sale-note">
      {saleCents(rental.amount)===0n
        ?'Reserva gratuita.':'Aluguel já quitado.'}
    </p>:<fieldset className="sale-fieldset" disabled={busy}>
      <strong>Cliente do aluguel</strong>
      {rental.clientId?<div className="sale-client-selected">
        <strong>{order.openingClient?.id===rental.clientId
          ?order.openingClient.name
          :'Cliente vinculado à reserva'}</strong>
      </div>:<ClientPicker share={draft} onChange={onChange}
        disabled={busy} onlyRegistered/>}

      <label>Pagamento do aluguel
        <select value={draft.mode} onChange={e=>onChange({
          mode:e.target.value,tenderedAmount:'',
        })}>
          {canReceive&&<option value="full">Receber integralmente</option>}
          {canReceive&&canFiado&&<option value="partial">Receber parcial + fiado</option>}
          {canFiado&&<option value="later">Lançar na ficha do cliente</option>}
          {!canReceive&&!canFiado&&<option value="later">Sem autorização financeira</option>}
        </select>
      </label>

      {draft.mode==='partial'&&<label>Valor recebido (R$)
        <input value={draft.amount} inputMode="decimal"
          onChange={e=>onChange({amount:e.target.value})}/>
      </label>}

      {draft.mode!=='later'&&<label>Forma de pagamento do aluguel
        <select value={draft.method} onChange={e=>onChange({
          method:e.target.value,tenderedAmount:'',
        })}>
          <option value="">Selecione</option>
          {Object.entries(paymentMethodLabel).map(([key,label])=>
            <option key={key} value={key}>{label}</option>)}
        </select>
      </label>}

      {draft.mode!=='later'&&draft.method==='CASH'&&<label>
        Dinheiro entregue (opcional)
        <input inputMode="decimal" value={draft.tenderedAmount}
          onChange={e=>onChange({tenderedAmount:e.target.value})}/>
        <small>Troco: {cashChange({
          amount:draft.mode==='full'?rental.outstandingAmount:draft.amount,
          tenderedAmount:draft.tenderedAmount,
        })}</small>
      </label>}

      {draft.mode!=='full'&&<p className="sale-note">
        O saldo não recebido permanecerá na ficha do cliente.
      </p>}
    </fieldset>}
  </section>;
}

const methodIcons={CASH:Banknote,PIX:QrCode,DEBIT_CARD:CreditCard,CREDIT_CARD:CreditCard};
function MethodPicker({value,onChange}){
  return <div className="sale-methods" role="group" aria-label="Forma de pagamento">
    {Object.entries(paymentMethodLabel).map(([code,label])=>{
      const Icon=methodIcons[code]??CreditCard;
      return <button type="button" key={code} aria-pressed={value===code} onClick={()=>onChange(code)}><Icon size={18} aria-hidden="true"/>{label}</button>;
    })}
  </div>;
}

function Checkout({order,busy,error,onSave,onClose,canFiado,canDiscount,canRent,canRentalBill,canReceive}){
  const [rentalDraft,setRentalDraft]=useState(()=>({
    clientId:order.rental?.clientId??null,
    clientName:'',
    name:'',
    mode:canReceive?'full':'later',
    amount:'',
    method:'',
    tenderedAmount:'',
  }));
  const [shares,setShares]=useState(()=>saleCents(order.total)===0n?[]:[newShare(inputMoney(order.total),openingParticipant(order))]);
  const [discount,setDiscount]=useState(null);
  const [discountOpen,setDiscountOpen]=useState(false);
  const [discountKind,setDiscountKind]=useState('FIXED');
  const [discountValue,setDiscountValue]=useState('');
  const [discountReason,setDiscountReason]=useState('');
  const [discountError,setDiscountError]=useState('');
  const net=discount?.total??order.total;
  function applyDiscount(remove=false){
    try {
      const next=remove?null:checkoutDiscount(order.total,discountKind,discountValue,discountReason);
      const total=next?.total??order.total;
      if(saleCents(total)===0n) setShares([]);
      else {
        const current=shares.length?shares:[newShare('',openingParticipant(order))];
        const amounts=equalSplit(total,current.length);
        setShares(current.map((share,i)=>({...share,amount:inputMoney(amounts[i]),fiado:false,payments:[newPayment(inputMoney(amounts[i]))]})));
      }
      setDiscount(next);setDiscountError('');setDiscountOpen(false);setLocalError('');
      if(remove){setDiscountValue('');setDiscountReason('');}
    }catch(err){setDiscountError(err.message);}
  }
  const [session,setSession]=useState(null);
  const [cashError,setCashError]=useState('');
  const [loadingCash,setLoadingCash]=useState(true);
  const [localError,setLocalError]=useState('');
  useEffect(()=>{let active=true;service.cash().then(r=>{if(active)setSession(r.session);}).catch(e=>{if(active)setCashError(financialError(e));}).finally(()=>{if(active)setLoadingCash(false);});return()=>{active=false;};},[]);
  function updateShare(key,patch){setShares(prev=>prev.map(s=>s.key===key?{...s,...patch}:s));setLocalError('');}
  function updatePayment(shareKey,paymentKey,patch){setShares(prev=>prev.map(s=>s.key===shareKey?{...s,payments:s.payments.map(p=>p.key===paymentKey?{...p,...patch}:p)}:s));setLocalError('');}
  function distribute(){
    try{
      const amounts=equalSplit(net,shares.length);
      setShares(prev=>prev.map((s,i)=>({...s,amount:inputMoney(amounts[i]),fiado:false,payments:[newPayment(inputMoney(amounts[i]))]})));
      setLocalError('');
    }catch(e){setLocalError(e.message);}
  }
  const single=shares.length===1;
  // '' recolhido, 'name' aberto, 'client' aberto já na busca de cliente cadastrado.
  const [payer,setPayer]=useState('');
  // Com um só pagante, o valor é sempre o total: não há campo para divergir.
  function removeShare(key){
    setShares(prev=>{
      const next=prev.filter(s=>s.key!==key);
      if(next.length!==1)return next;
      const amount=inputMoney(net);
      return [{...next[0],amount,fiado:false,payments:[{...newPayment(amount),method:next[0].payments[0]?.method??''}]}];
    });
    setLocalError('');
  }
  function addShare(){
    if(!single){setShares(prev=>[...prev,newShare()]);return;}
    try{
      const amounts=equalSplit(net,2).map(inputMoney);
      setShares(prev=>[{...prev[0],amount:amounts[0],fiado:false,payments:[newPayment(amounts[0])]},newShare(amounts[1])]);
      setLocalError('');
    }catch(e){setLocalError(e.message);}
  }
  let preview=null;
  let validation='';
  try{preview=checkoutData(shares,net,canFiado);}catch(e){validation=single?e.message.replace(' do participante 1',''):e.message;}
  let rentalPreview=null;
  let rentalValidation='';

  try {
    if(order.reservationId&&!order.rental){
      throw new Error('Atualize os dados da reserva.');
    }

    if(order.reservationId&&!canRent){
      throw new Error('Fechamento do aluguel não autorizado.');
    }

    if(order.rental&&!order.rental.billed&&
      saleCents(order.rental.outstandingAmount)>0n&&!canRentalBill){
      throw new Error('Cobrança do aluguel não autorizada.');
    }

    rentalPreview=rentalCheckoutData(
      order.rental,rentalDraft,{canFiado,canReceive}
    );
  }catch(e){rentalValidation=e.message;}

  const hasPayment=
    saleCents(preview?.paid??'0')+
    saleCents(rentalPreview?.paid??'0')>0n;

  let allocated=0n;
  for(const s of shares){try{allocated+=saleCents(s.amount||'0');}catch{/* campo em edição */}}
  function submit(e){
    e.preventDefault();
    if(busy||discountOpen)return;
    if(!preview){setLocalError(validation);return;}
    if(!rentalPreview){setLocalError(rentalValidation);return;}
    if(hasPayment&&!session){setLocalError('Abra seu caixa antes de receber a venda.');return;}
    onSave({expectedVersion:order.version,shares:preview.shares,...(discount?{discount:discount.input}:{}),...(rentalPreview.input?{rental:rentalPreview.input}:{})});
  }
  const blockedStock=order.stockWarnings?.some(w=>w.blocked);
  return <Modal title={'Fechar '+(order.kind==='DIRECT'?'venda':'comanda')+' #'+order.number} size="large" onClose={onClose} busy={busy}>
    <form className="sale-form sale-checkout" onSubmit={submit} noValidate>
      <div className="sale-checkout-summary">
        <div className="sale-checkout-total"><span>Total a pagar</span>
          <strong>{displayCents(
            saleCents(net)+saleCents(order.rental?.outstandingAmount??'0')
          )}</strong></div>
        {(discount||order.rental)&&<div><span>{order.reservationId?'Consumo bruto':'Subtotal'}</span>
          <strong>{formatCurrency(order.total)}</strong></div>}
        {discount&&<div><span>Desconto</span>
          <strong>{formatCurrency(discount.discountAmount)}</strong></div>}
        {order.rental&&<div><span>Saldo do aluguel</span>
          <strong>{formatCurrency(order.rental.outstandingAmount)}</strong></div>}
        {shares.length>1&&<div><span>{order.reservationId?'Consumo distribuído':'Distribuído'}</span>
          <strong>{displayCents(allocated)}</strong></div>}
        {preview&&rentalPreview&&<>
          <div><span>Receber agora</span><strong>{displayCents(
            saleCents(preview.paid)+saleCents(rentalPreview.paid)
          )}</strong></div>
          <div><span>Saldo na ficha</span><strong>{displayCents(
            saleCents(preview.debt)+saleCents(rentalPreview.debt)
          )}</strong></div>
        </>}
      </div>

      {order.reservationId&&<RentalFields
        order={order} draft={rentalDraft} busy={busy}
        canReceive={canReceive} canFiado={canFiado}
        onChange={patch=>{
          setRentalDraft(v=>({...v,...patch}));
          setLocalError('');
        }}/>}

    <StockWarnings order={order}/>
      {canDiscount&&saleCents(order.total)>0n&&<section className="sale-discount-panel">
        <div className="sale-section-header">
          <button type="button" className="secondary" aria-expanded={discountOpen} disabled={busy} onClick={()=>{setDiscountOpen(v=>!v);setDiscountError('');}}><Tag size={16}/>{discount?'Editar desconto':'Aplicar desconto'}</button>
          {discount&&<button type="button" className="secondary" disabled={busy} onClick={()=>applyDiscount(true)}>Retirar desconto</button>}
        </div>
        {discount&&<p className="sale-note">Desconto aplicado: {formatCurrency(discount.discountAmount)}{discount.input.reason?' · '+discount.input.reason:''}. Retirar o desconto redefine o rateio e os pagamentos.</p>}
        {discountOpen&&<div className="sale-discount-fields">
          <label>Tipo<select value={discountKind} disabled={busy} onChange={e=>{setDiscountKind(e.target.value);setDiscountValue('');}}><option value="FIXED">Valor em reais (R$)</option><option value="PERCENT">Percentual (%)</option></select></label>
          <label>{discountKind==='FIXED'?'Valor do desconto (R$)':'Desconto (%)'}<input inputMode="decimal" value={discountValue} onChange={e=>setDiscountValue(e.target.value)} disabled={busy} placeholder="0,00"/></label>
          <label className="sale-discount-reason">Motivo (opcional)<textarea rows={2} maxLength={500} value={discountReason} onChange={e=>setDiscountReason(e.target.value)} disabled={busy}/></label>
          <p className="sale-note sale-discount-reason">Aplicar ou retirar recalcula o rateio e redefine os pagamentos. Desconto integral dispensa pagamento, mas baixa os produtos do estoque.</p>
          <button type="button" className="sale-discount-reason" disabled={busy} onClick={()=>applyDiscount()}>Confirmar desconto</button>
        </div>}
        <ErrorMessage error={discountError}/>
      </section>}
      {loadingCash?<p className="sale-note">Consultando seu caixa...</p>:cashError?<ErrorMessage error={cashError}/>:<p className="sale-note">{session?'Caixa: '+session.cashRegister.name:'Nenhum caixa aberto. É necessário abrir caixa para receber pagamentos imediatos.'}</p>}
      {order.openingClientId&&!order.openingClient?.active&&<p role="status" className="sale-warning">O cliente da abertura está inativo. O nome foi mantido como avulso; para fiado, selecione um cliente ativo.</p>}
      <fieldset className="sale-fieldset" disabled={busy}>
        {shares.map((share,index)=>{
          let remainder=null;
          try{remainder=saleCents(share.amount)-share.payments.reduce((sum,p)=>sum+saleCents(p.amount||'0'),0n);}catch{/* campo em edição */}
          return <section className="sale-share" key={share.key}>
            <div className="sale-section-header"><h3>{single?'Forma de pagamento':'Participante '+(index+1)}</h3>{!single&&<button type="button" className="secondary" onClick={()=>removeShare(share.key)}><Trash2 size={15}/> Remover</button>}</div>
            {!single&&<><ClientPicker share={share} disabled={busy} onChange={patch=>updateShare(share.key,patch)}/>
            <label>Valor do participante (R$)<input value={share.amount} onChange={e=>updateShare(share.key,{amount:e.target.value,fiado:false})} inputMode="decimal" placeholder="0,00"/></label></>}
            {share.payments.length===0&&<p className="sale-note">Nenhum pagamento imediato.</p>}
            {share.payments.map(p=><div key={p.key} className="sale-payment-row">
              <MethodPicker value={p.method} onChange={method=>updatePayment(share.key,p.key,{method,tenderedAmount:''})}/>
              <label>Valor (R$)<input inputMode="decimal" placeholder="0,00" value={p.amount} onChange={e=>updatePayment(share.key,p.key,{amount:e.target.value})}/></label>
              {p.method==='CASH'&&<label>Dinheiro entregue (opcional)<input inputMode="decimal" placeholder="Igual ao valor" value={p.tenderedAmount} onChange={e=>updatePayment(share.key,p.key,{tenderedAmount:e.target.value})}/><small>Troco: {cashChange(p)}</small></label>}
              <button type="button" title="Remover pagamento" aria-label="Remover pagamento" className="secondary sale-icon" onClick={()=>updateShare(share.key,{payments:share.payments.filter(item=>item.key!==p.key),fiado:false})}><Trash2 size={17}/></button>
            </div>)}
            <button type="button" className="secondary sale-add-payment" disabled={share.payments.length>=8} onClick={()=>updateShare(share.key,{payments:[...share.payments,newPayment(remainder>0n?inputMoney(saleDecimal(remainder)):'')],fiado:false})}><Plus size={15}/> {share.payments.length?'Usar outra forma também':'Adicionar pagamento'}</button>
            {single&&<div className="sale-payer">
              <button type="button" className="secondary sale-payer-toggle" aria-expanded={Boolean(payer)} onClick={()=>setPayer(value=>value?'':'name')}><span>Quem paga (opcional)</span><strong>{share.clientName||share.name.trim()||'Consumidor avulso'}</strong><ChevronDown size={18} aria-hidden="true"/></button>
              {payer&&<ClientPicker share={share} disabled={busy} startExpanded={payer==='client'} onChange={patch=>updateShare(share.key,patch)}/>}
            </div>}
            {remainder!==null&&remainder>0n&&<div className="sale-warning"><AlertCircle size={18}/><div><strong>Restante: {formatCurrency(saleDecimal(remainder))}</strong>{canFiado&&share.clientId?<label className="sale-check"><input type="checkbox" checked={share.fiado} onChange={e=>updateShare(share.key,{fiado:e.target.checked})}/> Lançar o saldo na ficha do cliente</label>:<p>Para lançar fiado, vincule um cliente cadastrado e tenha permissão.</p>}{single&&!payer&&canFiado&&!share.clientId&&<button type="button" className="secondary" onClick={()=>setPayer('client')}>Vincular cliente</button>}</div></div>}
          </section>;
        })}
        {shares.length>0&&<div className="sale-actions"><button type="button" className="secondary" disabled={shares.length>=30} onClick={addShare}>{single?<><Users size={16}/> Dividir conta</>:<><Plus size={16}/> Participante</>}</button>{shares.length>1&&<button type="button" className="secondary" onClick={distribute}>Dividir igualmente</button>}</div>}
      </fieldset>
      {shares.length>1&&<p className="sale-note">Dividir igualmente redefine os valores e os pagamentos dos participantes. Também é possível informar os valores manualmente.</p>}
      {validation&&<p className="sale-note">{validation}</p>}
      {rentalValidation&&<p className="sale-note">{rentalValidation}</p>}
      <ErrorMessage error={localError||error}/>
      <Actions busy={busy} disabled={discountOpen||Boolean(blockedStock)||!preview||!rentalPreview||(hasPayment&&(loadingCash||!session))} onClose={onClose} label="Confirmar fechamento"/>
    </form>
  </Modal>;
}
function ItemRow({item,busy,canEdit,canTransfer,onChange,onTransfer}){
  const saved=saleQuantityInput(item.quantity);
  const [qty,setQty]=useState(saved);
  const [error,setError]=useState('');
  function save(value){
    try{
      const next=stockQuantity(value,{allowZero:false});
      if(item.itemKind==='DAY_USE')wholePeople(next);
      setError('');
      if(stockMilli(next)!==stockMilli(item.quantity))onChange(item.id,next);
    }catch(err){setError(err.message);}
  }
  function step(delta){
    try{save(stepSaleQuantity(saved,delta).replace(',','.'));}catch(err){setError(err.message);}
  }
  return <div className="sale-item">
    <div className="sale-item-name"><strong>{item.productName}</strong><small>{formatCurrency(item.unitPrice)} / {item.unit}</small>{item.itemKind==='DAY_USE'&&<small>{dayUseDetails(item)}</small>}</div>
    <strong className="sale-item-amount">{formatCurrency(item.amount)}</strong>
    {canEdit?<form className="sale-item-quantity" onSubmit={e=>{e.preventDefault();save(qty);}}>
      <button type="button" className="secondary sale-icon" aria-label={'Diminuir '+item.productName} disabled={busy||stockMilli(item.quantity)<=1000n} onClick={()=>step(-1)}><Minus size={18}/></button>
      <input aria-label={'Quantidade de '+item.productName} inputMode="decimal" value={qty} onChange={e=>setQty(e.target.value)} disabled={busy}/>
      {qty!==saved
        ?<button type="submit" className="sale-icon" title="Salvar quantidade" aria-label="Salvar quantidade" disabled={busy}><Check size={18}/></button>
        :<button type="button" className="secondary sale-icon" aria-label={'Aumentar '+item.productName} disabled={busy} onClick={()=>step(1)}><Plus size={18}/></button>}
    </form>:<span>{formatQuantity(item.quantity)} {unitLabel(item.unit,item.quantity)}</span>}
    {(canEdit||canTransfer)&&<div className="sale-item-actions">
      {canTransfer&&<button type="button" className="sale-item-action" disabled={busy} onClick={()=>onTransfer(item)}><ArrowLeftRight size={16}/> Transferir</button>}
      {canEdit&&<button type="button" className="sale-item-action danger" aria-label={'Remover '+item.productName} disabled={busy} onClick={()=>onChange(item.id,'0.000')}><Trash2 size={16}/><span className="sale-item-remove-label">Remover</span></button>}
    </div>}
    <ErrorMessage error={error}/>
  </div>;
}
const openOrders=params=>service.list({...params,status:'OPEN',kind:'ALL'});
function TransferForm({order,item,busy,error,onSave,onClose}){
  const search=useSearch(openOrders,'orders');
  const [destination,setDestination]=useState(null);
  const [quantity,setQuantity]=useState(saleQuantityInput(item.quantity));
  let preview=null,validation='';
  try{if(item.itemKind==='DAY_USE')wholePeople(stockQuantity(saleQuantityInput(quantity),{allowZero:false}));preview=transferPreview(item,quantity);}catch(err){validation=err.message;}
  const options=search.items.filter(o=>o.id!==order.id);
  return <Modal title="Transferir item" size="medium" busy={busy} onClose={onClose}>
    <form className="sale-form sale-transfer-form" onSubmit={e=>{e.preventDefault();if(!busy&&destination&&preview)onSave({itemId:item.id,destinationOrderId:destination.id,quantity:preview.quantity,expectedVersion:order.version,expectedDestinationVersion:destination.version});}}>
      <div className="sale-share-result"><div><strong>{item.productName}</strong><small>Origem: #{order.number} · {order.name}</small></div><strong>{formatQuantity(item.quantity)} {unitLabel(item.unit,item.quantity)}</strong></div>
      <label>Quantidade a transferir<input inputMode="decimal" value={quantity} onChange={e=>setQuantity(e.target.value)} disabled={busy} /></label>
      <ErrorMessage error={validation}/>
      <label>Buscar comanda de destino</label>
      <div className="sale-search"><input aria-label="Nome, número ou mesa" placeholder="Nome, número ou mesa" value={search.draft} maxLength={120} onChange={e=>search.setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();search.searchNow();}}}/><button type="button" className="secondary" disabled={busy} onClick={search.searchNow}><Search size={16}/> Buscar</button></div>
      <ErrorMessage error={search.error}/>
      <div className="sale-catalog sale-transfer-options">
        {search.loading?<p>Buscando comandas abertas...</p>:options.length?options.map(o=><button type="button" key={o.id} disabled={busy} className={'sale-product-button '+(destination?.id===o.id?'selected':'')} aria-pressed={destination?.id===o.id} onClick={()=>setDestination(o)}><span><strong>#{o.number} · {o.name}</strong><small>{o.table?.name||'Sem mesa'} · {o.kind==='TAB'?'Comanda':'Venda'}</small></span><strong>{formatCurrency(o.total)}</strong></button>):<p>Nenhuma outra comanda aberta nesta página.</p>}
      </div>
      {(search.hasMore||search.page>1)&&<PaginacaoLista page={search.page} hasMore={search.hasMore} loading={busy||search.loading} onPageChange={search.setPage}/>}
      {destination&&<p className="sale-note">Destino: <strong>#{destination.number} · {destination.name}</strong></p>}
      {preview&&<><div className="sale-checkout-summary"><div><span>Restará no item de origem</span><strong>{formatCurrency(preview.sourceAmount)}</strong></div><div><span>Item enviado ao destino</span><strong>{formatCurrency(preview.destinationAmount)}</strong></div></div>
      {preview.difference!==0n&&<p className="sale-warning">A divisão fracionada altera a soma dos valores em {preview.difference>0n?'+':'−'}{displayCents(preview.difference>0n?preview.difference:-preview.difference)} devido ao arredondamento por item.</p>}</>}
      <p className="sale-note">O preço original será mantido. Estoque e financeiro só são movimentados no fechamento.</p>
      <ErrorMessage error={error}/>
      <Actions busy={busy} disabled={!destination||!preview} label="Confirmar transferência" onClose={onClose}/>
    </form>
  </Modal>;
}
function CorrectionForm({order,kind,busy,error,onSave,onClose}){
  const [preview,setPreview]=useState(null);
  const [failure,setFailure]=useState('');
  const [reason,setReason]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const [keepTable,setKeepTable]=useState(false);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;
    setPreview(null);setFailure('');setConfirmed(false);
    service.correctionPreview(order.id).then(({preview:result})=>{
      if(!active)return;
      setPreview(result);setKeepTable(kind==='REOPEN'&&result.tableAvailable);
    }).catch(err=>{if(active)setFailure(financialError(err));});
    return()=>{active=false;};
  },[order.id,kind,revision]);
  const hasRefund=Boolean(preview&&saleCents(preview.refundedAmount)>0n);
  const allowed=preview&&confirmed&&(!hasRefund||preview.session);
  return <Modal title={(kind==='REOPEN'?'Reabrir':'Estornar')+' #'+order.number} size="medium" busy={busy} onClose={onClose}>
    <form className="sale-form sale-correction-form" onSubmit={e=>{e.preventDefault();if(!busy&&allowed)onSave({
      kind,reason:reason.trim()||null,expectedVersion:preview.expectedVersion,expectedRefundHash:preview.refundHash,
      keepTable:kind==='REOPEN'&&keepTable,sessionId:hasRefund?preview.session.id:null,
    });}}>
      <p>Os produtos voltarão ao estoque e o fiado do consumo será cancelado. {kind==='REOPEN'?'Uma nova comanda será aberta com os mesmos itens e preços, para você corrigir e fechar novamente.':'O fechamento original permanecerá no histórico.'}</p>

      {order.reservationId&&<div className="sale-warning">
        <AlertCircle size={18}/>
        <div>A reserva continuará na agenda. O sinal anterior será
          preservado, e apenas o pagamento líquido do aluguel feito
          neste fechamento será devolvido.</div>
      </div>}
      {kind==='REOPEN'&&saleCents(order.discountAmount??'0')>0n&&<div className="sale-warning">O desconto original não será reaplicado automaticamente. A nova comanda começa com os valores integrais dos itens.</div>}
      <div className="sale-section-header"><h3>Valores da correção</h3><button type="button" className="secondary" disabled={busy} onClick={()=>setRevision(r=>r+1)}><RefreshCw size={16}/> Atualizar</button></div>
      {!preview&&!failure&&<p role="status">Consultando recebimentos...</p>}
      <ErrorMessage error={failure}/>
      {preview&&<>
        <div className="sale-checkout-summary">
          <div><span>Devolver ao cliente</span><strong>{formatCurrency(preview.refundedAmount)}</strong></div>
          <div><span>{order.reservationId?'Fiado do consumo a cancelar':'Fiado a cancelar'}</span><strong>{formatCurrency(preview.canceledDebt)}</strong></div>
        </div>

        {order.reservationId&&<div className="sale-checkout-summary">
          <div><span>Estorno de consumo</span>
            <strong>{formatCurrency(preview.consumptionRefundedAmount??'0.00')}</strong></div>
          <div><span>Estorno de aluguel</span>
            <strong>{formatCurrency(preview.rentalRefundedAmount??'0.00')}</strong></div>
        </div>}
        {preview.refunds.map(r=><div key={r.method} className="sale-share-result"><span>{paymentMethodLabel[r.method]||r.method}</span><strong>{formatCurrency(r.amount)}</strong></div>)}
        {hasRefund&&(preview.session?<p className="sale-note">Estorno no caixa: <b>{preview.session.cashRegister?.name}</b>.</p>:<div className="sale-warning">Abra seu caixa antes de registrar a devolução.</div>)}
        {hasRefund&&<div className="sale-warning"><AlertCircle size={18}/><div>O sistema registra a devolução financeira, mas não envia Pix nem estorna cartão automaticamente. Efetue a devolução real ao cliente conforme o valor confirmado.</div></div>}
        {kind==='REOPEN'&&order.table&&<label className="sale-check"><input type="checkbox" checked={keepTable} disabled={busy||!preview.tableAvailable} onChange={e=>setKeepTable(e.target.checked)}/>{preview.tableAvailable?'Manter mesa '+order.table.name:'Mesa anterior indisponível — reabrir sem mesa'}</label>}
        <label>Motivo da correção (opcional)<textarea rows={3} maxLength={500} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)} placeholder="Ex.: quantidade lançada incorretamente"/></label>
        <label className="sale-check"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> Confirmo os valores e a devolução dos itens ao estoque.</label>
      </>}
      <ErrorMessage error={error}/>
      <Actions busy={busy} disabled={!allowed} label={kind==='REOPEN'?'Confirmar reabertura':'Confirmar estorno'} onClose={onClose}/>
    </form>
  </Modal>;
}
function Detail({order,controls,busy,onBack,onRefresh,onAdd,onAddDayUse,onUpdate,onClose,onCancel,onCorrect,onView,onTransfer}){
  const open=order.status==='OPEN';
  const noun=order.kind==='DIRECT'?'venda':'comanda';
  const canAdd=open&&controls.edit;
  const [pane,setPane]=useState('products');
  const count=order.items?.length||0;
  const canClose=open&&controls.close;
  const closeDisabled=busy||(!count&&!order.reservationId);
  return <div className={'sale-detail'+(open?' is-open':'')}>
    <div className="sale-order-head">
      <button type="button" className="secondary sale-head-action" aria-label="Voltar" title="Voltar" disabled={busy} onClick={onBack}><ArrowLeft size={18}/><span>Voltar</span></button>
      <div className="sale-order-info">
        <h2>{order.kind==='DIRECT'?'Venda':'Comanda'} #{order.number} · {order.name}</h2>
        <p><Status value={orderStatus(order)}/><span>{order.table?.name||'Sem mesa'} · {formatDateTime(order.createdAt)}</span></p>
        {order.note&&<p>{order.note}</p>}
      </div>
      <div className="sale-order-total">
        <span>{order.reservationId?'Total do consumo':'Total'}</span>
        <strong>{formatCurrency(order.total)}</strong>
      </div>
      <button type="button" className="secondary sale-head-action" aria-label="Atualizar" title="Atualizar" disabled={busy} onClick={onRefresh}><RefreshCw size={18}/><span>Atualizar</span></button>
    </div>

    {order.reservationId&&<section className="sale-panel sale-rental-detail">
      <h3>Reserva vinculada</h3>
      <strong>{order.reservation?.court?.name||
        order.reservation?.courtName||'Quadra reservada'}</strong>

      {order.rental&&<div className="sale-checkout-summary">
        <div><span>Valor do aluguel</span>
          <strong>{formatCurrency(order.rental.amount)}</strong></div>
        <div><span>Aluguel já recebido</span>
          <strong>{formatCurrency(order.rental.paidAmount)}</strong></div>
        <div><span>Saldo do aluguel</span>
          <strong>{formatCurrency(order.rental.outstandingAmount)}</strong></div>
        <div><span>Total restante da comanda</span>
          <strong>{displayCents(
            saleCents(order.total)+saleCents(order.rental.outstandingAmount)
          )}</strong></div>
      </div>}

      {order.status==='CLOSED'&&order.rentalBalanceAtClose!=null&&
        <div className="sale-checkout-summary">
          <div><span>Aluguel pendente no fechamento</span>
            <strong>{formatCurrency(order.rentalBalanceAtClose)}</strong></div>
          <div><span>Aluguel recebido no fechamento</span>
            <strong>{formatCurrency(order.rentalPaidAtClose)}</strong></div>
          <div><span>Saldo de aluguel deixado na ficha</span>
            <strong>{displayCents(
              saleCents(order.rentalBalanceAtClose)-
              saleCents(order.rentalPaidAtClose)
            )}</strong></div>
          <div><span>Total no fechamento</span>
            <strong>{displayCents(
              saleCents(order.total)+saleCents(order.rentalBalanceAtClose)
            )}</strong></div>
        </div>}
    </section>}

      {order.reopenedFrom&&<section className="sale-panel sale-correction-history"><div><strong>Reabertura da venda #{order.reopenedFrom.order.number}</strong><p className="sale-note">Itens e preços recuperados do fechamento anterior. Se houver desconto, reaplique no novo fechamento.</p></div><button type="button" className="secondary" disabled={busy} onClick={()=>onView(order.reopenedFrom.order.id)}>Ver venda original</button></section>}
    {order.correction&&<section className="sale-panel sale-correction-history"><div><strong>{order.correction.kind==='REOPEN'?'Venda reaberta':'Venda estornada'}</strong><p>Devolvido: <b>{formatCurrency(order.correction.refundedAmount)}</b></p><p className="sale-note">{formatDateTime(order.correction.createdAt)} · {order.correction.actor?.name}</p><p>{order.correction.reason}</p></div>{order.correction.replacement&&<button type="button" disabled={busy} onClick={()=>onView(order.correction.replacement.id)}>Ver nova comanda #{order.correction.replacement.number}</button>}</section>}
    <StockWarnings order={order}/>
    {canAdd&&<div className="sale-pane-tabs" role="group" aria-label="Alternar entre adicionar e conta">
      <button type="button" aria-pressed={pane==='products'} onClick={()=>setPane('products')}>Adicionar</button>
      <button type="button" aria-pressed={pane==='items'} onClick={()=>setPane('items')}>Conta ({count})</button>
    </div>}
    <div className={'sale-detail-grid'+(canAdd?' with-catalog show-'+pane:'')}>
      {canAdd&&<Catalog busy={busy} items={order.items??[]} products={controls.products} dayUse={{price:controls.discount,configure:controls.dayUsePrice}} onAdd={onAdd} onAddDayUse={onAddDayUse}/>}
      <section className="sale-panel sale-items-panel">
        <div className="sale-section-header"><h3>Itens da {noun}</h3><span className="sale-note">{count} {count===1?'item':'itens'}</span></div>
        {!count&&<p className="sale-empty">{canAdd?'Nenhum item lançado. Toque em um item para começar.':'Nenhum item lançado.'}</p>}
        {order.items?.map(item=><ItemRow key={item.id+':'+item.quantity} item={item} busy={busy} canEdit={open&&controls.edit} canTransfer={open&&controls.transfer} onChange={onUpdate} onTransfer={onTransfer}/>)}
        {open&&controls.cancel&&<button type="button" className="sale-item-action danger sale-cancel-order" disabled={busy} onClick={onCancel}><X size={16}/> Cancelar {noun}</button>}
      </section>
    </div>
    {open&&<div className="sale-bottom-bar">
      <div role="status"><span>{order.reservationId?'Total do consumo':'Total'}</span><strong>{formatCurrency(order.total)}</strong></div>
      {canClose&&<button type="button" disabled={closeDisabled} onClick={onClose}><ReceiptText size={18}/> Fechar {noun}</button>}
    </div>}
    {!!order.transfers?.length&&<section className="sale-panel">
      <h3>Transferências recentes</h3>
      {order.transfers.map(t=>{const outgoing=t.sourceOrder.id===order.id;const counterpart=outgoing?t.destinationOrder:t.sourceOrder;
        return <div className="sale-share-result" key={t.id}><div><strong>{outgoing?'Enviado':'Recebido'} · {formatQuantity(t.quantity)} {unitLabel(t.sourceItem.unit,t.quantity)} {t.sourceItem.productName}</strong><small>{formatDateTime(t.createdAt)} · {t.actor.name} · {formatCurrency(t.destinationAmount)}</small></div><button type="button" className="secondary" disabled={busy} onClick={()=>onView(counterpart.id)}>{outgoing?'Destino':'Origem'} #{counterpart.number}</button></div>;
      })}
    </section>}
    {order.status==='CLOSED'&&<section className="sale-panel">
      <h3>Fechamento registrado</h3>
      {saleCents(order.discountAmount??'0')>0n&&<div className="sale-discount-panel"><div className="sale-share-result"><span>Subtotal: {formatCurrency(order.grossTotal)}</span><strong>Desconto: {formatCurrency(order.discountAmount)}{order.discountRate?' ('+inputMoney(order.discountRate)+'%)':''}</strong><span>Total líquido: {formatCurrency(order.total)}</span></div><p className="sale-note">Motivo: {order.discountReason}</p></div>}
      {order.shares?.length===0&&<p>{order.reservationId?'Nenhum consumo cobrado.':'Venda sem valor a receber.'}</p>}
      {order.shares?.map(s=><div className="sale-share-result" key={s.id}><div><strong>{s.name}</strong><small>Total: {formatCurrency(s.amount)}</small></div><span>Recebido: <b>{formatCurrency(s.paidAtClose)}</b></span><span>Fiado original: <b>{formatCurrency(s.outstandingAtClose)}</b></span></div>)}
      {order.payments?.map(p=><div className="sale-share-result" key={p.id}><span>{paymentMethodLabel[p.method]}</span><strong>{formatCurrency(p.amount)}</strong>{saleCents(p.changeAmount)>0n&&<span>Troco: {formatCurrency(p.changeAmount)}</span>}</div>)}
      {!order.correction&&controls.correct&&<div className="sale-actions sale-correction-actions">
        <button type="button" className="secondary" disabled={busy} onClick={()=>onCorrect('reverse')}><Undo2 size={16}/> Estornar venda</button>
        {controls.reopen&&<button type="button" disabled={busy} onClick={()=>onCorrect('reopen')}><RotateCcw size={16}/> Reabrir para corrigir</button>}
      </div>}
      <p className="sale-note">Valores do fechamento original. Recebimentos posteriores de fiado ficam em Contas a receber.</p>
    </section>}
  </div>;
}
// A consulta de mesas não traz valores: o total vem da lista de comandas em aberto.
// Sem resposta, a mesa apenas fica sem o total.
async function loadTableTotals(tables,isActive,onLoad){
  const missing=new Set(tables.filter(t=>t.order).map(t=>t.order.id));
  const totals={};
  try{
    for(let page=1;missing.size&&page<=10;page++){
      const result=await service.list({status:'OPEN',kind:'ALL',page});
      if(!isActive())return;
      for(const order of result.orders)if(missing.delete(order.id))totals[order.id]={value:order.total,rental:Boolean(order.reservationId)};
      onLoad({...totals});
      if(!result.hasMore)return;
    }
  }catch{/* o total é complementar */}
}
function TableCard({table,total,controls,busy,blocked,onView,onEdit,onOpen}){
  const {order,active}=table;
  return <article className={'sale-card sale-table-card '+(order?'occupied':active?'free':'inactive')}>
    <div className="sale-section-header">
      <h3>{order?<button type="button" className="sale-card-open sale-card-link" aria-label={'Abrir comanda #'+order.number+' de '+order.name+', '+table.name} disabled={busy} onClick={onView}>{table.name}</button>:table.name}</h3>
      <span className={'sale-badge '+(active?(order?'occupied':'closed'):'canceled')}>{!active?'Inativa':order?'Ocupada':'Livre'}</span>
    </div>
    {order?<p><strong>{order.name}</strong><br/>Comanda #{order.number}</p>:<p>{active?'Sem comanda':'Fora de uso'}</p>}
    <div className="sale-actions">
      {controls.tables&&<button type="button" className="secondary" disabled={blocked} aria-label={'Editar '+table.name} title="Editar mesa" onClick={onEdit}><Pencil size={16}/></button>}
      {order?total&&<p className="sale-table-total"><span>{total.rental?'Consumo':'Total'}</span><strong>{formatCurrency(total.value)}</strong></p>
        :controls.open&&active&&<button type="button" className="sale-card-open" disabled={blocked} onClick={onOpen}><Plus size={16}/> Nova comanda</button>}
    </div>
  </article>;
}
export default function Comandas({user,csrf}){
  const [searchParams,setSearchParams] = useSearchParams();
  const requestedOrderId = searchParams.get('orderId');

  const controls={
    rentalClose:['reservations.read','reservations.manage','courts.read','charges.read'].every(p=>hasPermission(user,p)),
    rentalBill:hasPermission(user,'charges.create'),
    rentalReceive:hasPermission(user,'payments.receive'),
    dayUsePrice:hasPermission(user,'arena.edit'),
    discount:hasPermission(user,'sales.discount'),transfer:hasPermission(user,'sales.transfer'),open:hasPermission(user,'sales.open'),edit:hasPermission(user,'sales.edit'),close:hasPermission(user,'sales.close'),fiado:hasPermission(user,'sales.fiado'),cancel:hasPermission(user,'sales.cancel'),correct:hasPermission(user,'sales.reverse'),reopen:['sales.reverse','sales.reopen','sales.open','sales.edit'].every(p=>hasPermission(user,p)),tables:hasPermission(user,'tables.manage'),products:hasPermission(user,'products.read')};
  const [tab,setTab]=useState('orders');
  const [status,setStatus]=useState('OPEN');
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [kind,setKind]=useState('ALL');
  const [draft,setDraft]=useState('');
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(1);
  const [revision,setRevision]=useState(0);
  const [rows,setRows]=useState([]);
  const [tableTotals,setTableTotals]=useState({});
  const [hasMore,setHasMore]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [feedback,setFeedback]=useState('');
  const [order,setOrder]=useState(null);
  const [modal,setModal]=useState(null);
  const [table,setTable]=useState(null);
  const [pending,setPending]=useState(()=>readPending(user));
  const [busy,setBusy]=useState(false);
  const executing=useRef(false);
  const blocked=busy||Boolean(pending);
  useEffect(()=>{
    if(order)return;
    let active=true;
    setLoading(true);setRows([]);setHasMore(false);setTableTotals({});
    const request=tab==='orders'?service.list({status,kind,search,page}):service.tables({search,page});
    request.then(r=>{if(active){setRows(tab==='orders'?r.orders:r.tables);setHasMore(r.hasMore);if(tab==='tables')loadTableTotals(r.tables,()=>active,setTableTotals);}}).catch(e=>{if(active)setError(financialError(e));}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[tab,status,kind,search,page,revision,order]);
  useLiveSearch(draft,search,value=>{setPage(1);setSearch(value);});
  function refresh(){setRevision(r=>r+1);}
  function switchTab(next){if(next===tab){refresh();return;}setRows([]);setPage(1);setSearch('');setDraft('');setError('');setTab(next);}
  function openModal(name,selected=null){if(blocked)return;setTable(selected);setError('');setModal(name);}
  function clearPending(){sessionStorage.removeItem(pendingKey(user));setPending(null);}
  async function run(action,operation=null,resumed=false){
    if(executing.current)return;
    executing.current=true;setBusy(true);setError('');setFeedback('');
    try{
      if(operation){sessionStorage.setItem(pendingKey(user),JSON.stringify(operation));setPending(operation);}
      let result;
      try{result=await action();}
      catch(err){
        const definitive=[400,403,404,409,422].includes(err.status);
        if(operation){
          if(definitive&&(!resumed||['correct','transfer','dayUse'].includes(operation.kind)||([409].includes(err.status)&&err.detail==='Comanda alterada. Atualize os dados')))clearPending();
          else setModal(null);
        }
        setError(financialError(err,operation?'Operação não confirmada. Retome com a mesma chave.':'Não foi possível concluir. Atualize a consulta.'));
        return;
      }
      if(operation)clearPending();
      if(result.order)setOrder(result.order);
      setModal(null);setTable(null);
      if(operation?.kind==='close')setFeedback(result.order.negativeStock?.length?'Fechamento concluído. Atenção: há produtos com estoque negativo.':'Fechamento concluído.');
      else if(operation?.kind==='correct')setFeedback(operation.data.kind==='REOPEN'?'Comanda reaberta. Corrija os itens e feche novamente.':'Venda estornada. Estoque e fiado atualizados.');
      else if(operation?.kind==='transfer')setFeedback('Item transferido. As duas comandas foram atualizadas.');
      else if(operation?.kind==='cancel')setFeedback('Comanda cancelada.');
      else if(operation?.kind==='open')setFeedback('Comanda aberta.');
      refresh();
    }catch{setModal(null);setError('Não foi possível gravar ou recuperar a operação. Confira o registro antes de repetir.');}
    finally{executing.current=false;setBusy(false);}
  }
  function send(operation,resumed=false){
    if(!controls[['add','dayUse'].includes(operation.kind)?'edit':operation.kind]||(operation.kind==='correct'&&operation.data.kind==='REOPEN'&&!controls.reopen))return;
    return run(()=>operation.kind==='open'?service.open(operation.data,csrf):
      operation.kind==='add'?service.add(operation.id,operation.data,csrf):
      operation.kind==='dayUse'?service.addDayUse(operation.id,operation.data,csrf):
      operation.kind==='close'?service.close(operation.id,operation.data,csrf):
      operation.kind==='correct'?service.correct(operation.id,operation.data,csrf):
      operation.kind==='transfer'?service.transfer(operation.id,operation.data,csrf):
      service.cancel(operation.id,operation.data,csrf),operation,resumed);
  }
  function request(kind,data,id){
    if(blocked)return;
    return send({kind,id,data:{...data,operationKey:crypto.randomUUID()}});
  }
  // Produto já lançado pelo mesmo preço soma na linha existente; caso contrário, nova linha.
  function addProduct(product,quantity){
    if(blocked)return;
    const line=order.items?.find(i=>i.productId===product.id&&saleCents(i.unitPrice)===saleCents(product.salePrice));
    if(!line)return request('add',{productId:product.id,quantity,expectedVersion:order.version},order.id);
    const next=stockDecimal(stockMilli(line.quantity)+stockMilli(quantity));
    return run(()=>service.update(order.id,line.id,{quantity:next,expectedVersion:order.version},csrf));
  }
  // Mesma data, horário e preço soma na linha existente, como nos produtos.
  function addDayUse(data){
    if(blocked)return;
    const {unitPrice,...input}=data;
    const line=dayUseLine(order.items,data);
    if(!line)return request('dayUse',{...input,expectedVersion:order.version},order.id);
    const next=stockDecimal(stockMilli(line.quantity)+stockMilli(data.quantity));
    return run(()=>service.update(order.id,line.id,{quantity:next,expectedVersion:order.version},csrf));
  }
  function view(id){if(busy)return;run(()=>service.get(id));}

  useEffect(()=>{
    if(!requestedOrderId || busy || executing.current) return;

    const next = new URLSearchParams(searchParams);
    next.delete('orderId');

    setSearchParams(next,{replace:true});
    view(requestedOrderId);
  },[requestedOrderId,busy]);

  function onBack(){if(busy)return;setOrder(null);setFeedback('');setError('');refresh();}
  return <div className="sales-page">
    {pending&&<div className="sale-warning"><AlertCircle size={20}/><div><strong>Operação aguardando confirmação</strong><p>Retome a solicitação original para evitar duplicidade.</p><button type="button" disabled={busy} onClick={()=>send(pending,true)}>Retomar operação</button></div></div>}
    {feedback&&<p role="status" className="financial-feedback success">{feedback}</p>}
    {!modal&&<ErrorMessage error={error}/>}
    {order?<Detail key={order.id} order={order} controls={controls} busy={blocked}
      onBack={onBack} onRefresh={()=>view(order.id)}
      onAdd={addProduct} onAddDayUse={addDayUse}
      onUpdate={(id,quantity)=>{if(!blocked)run(()=>service.update(order.id,id,{quantity,expectedVersion:order.version},csrf));}}
      onClose={()=>openModal('close')} onCancel={()=>openModal('cancel')} onCorrect={openModal} onView={view} onTransfer={item=>openModal('transfer',item)}/>
    :<>
      <div className="sale-toolbar">
        <div className="sale-tabs"><button type="button" className={tab==='orders'?'active':'secondary'} aria-pressed={tab==='orders'} onClick={()=>switchTab('orders')}><ReceiptText size={16}/> Comandas e vendas</button><button type="button" className={tab==='tables'?'active':'secondary'} aria-pressed={tab==='tables'} onClick={()=>switchTab('tables')}><LayoutGrid size={16}/> Mesas</button></div>
        <div className="sale-toolbar-actions">
          <button type="button" className="secondary sale-refresh" aria-label="Atualizar lista" title="Atualizar" disabled={busy} onClick={refresh}><RefreshCw size={18}/></button>
          {tab==='orders'&&controls.open&&<><button type="button" className="secondary" disabled={blocked} onClick={()=>request('open',{kind:'DIRECT'},undefined)}><ShoppingBag size={16}/> Venda direta</button><button type="button" disabled={blocked} onClick={()=>openModal('open')}><Plus size={16}/> Nova comanda</button></>}
          {tab==='tables'&&controls.tables&&<button type="button" disabled={blocked} onClick={()=>openModal('table')}><Plus size={16}/> Nova mesa</button>}
        </div>
      </div>
      <form className="sale-filter-bar sale-filter-compact" onSubmit={e=>{e.preventDefault();setPage(1);setSearch(draft);refresh();}}>
        <div className="sale-filter-main">
          <div className="sale-search-field"><Search size={18} aria-hidden="true"/><input type="search" aria-label={tab==='orders'?'Buscar comanda por nome, número ou mesa':'Buscar mesa'} enterKeyHint="search" value={draft} onChange={e=>setDraft(e.target.value)} placeholder={tab==='orders'?'Nome, número ou mesa':'Nome da mesa'} maxLength={120}/></div>
          <div className="sale-filter-actions">
            {tab==='orders'&&<button type="button" className="secondary" aria-expanded={filtersOpen} aria-controls="sale-filter-options" onClick={()=>setFiltersOpen(open=>!open)}><SlidersHorizontal size={16}/> Filtros{status!=='OPEN'||kind!=='ALL'?' ('+([status!=='OPEN',kind!=='ALL'].filter(Boolean).length)+')':''}</button>}
            {(draft||search||status!=='OPEN'||kind!=='ALL')&&<button type="button" className="secondary" onClick={()=>{setDraft('');setSearch('');setStatus('OPEN');setKind('ALL');setPage(1);refresh();}}>Limpar</button>}
          </div>
        </div>
        {tab==='orders'&&<><div className="sale-filter-options" id="sale-filter-options" hidden={!filtersOpen}>
          <label>Situação<select value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="OPEN">Em aberto</option><option value="CLOSED">Fechadas</option><option value="CANCELED">Canceladas em aberto</option><option value="CORRECTED">Estornadas e reabertas</option><option value="ALL">Todas</option></select></label>
          <label>Tipo<select value={kind} onChange={e=>{setKind(e.target.value);setPage(1);}}><option value="ALL">Todos</option><option value="TAB">Comandas</option><option value="DIRECT">Vendas diretas</option></select></label>
        </div><div className="sale-filter-summary" role="status"><span>{{OPEN:'Em aberto',CLOSED:'Fechadas',CANCELED:'Canceladas em aberto',CORRECTED:'Estornadas e reabertas',ALL:'Todas as situações'}[status]}</span>{kind!=='ALL'&&<span>{kind==='TAB'?'Comandas':'Vendas diretas'}</span>}</div></>}
      </form>
      {loading?<p className="sale-empty">Carregando...</p>:!rows.length?<p className="sale-empty">{tab==='orders'?'Nenhuma comanda ou venda encontrada.':'Nenhuma mesa cadastrada.'}</p>:<div className="sale-card-grid">
        {tab==='orders'?rows.map(item=><article className="sale-card" key={item.id}><div className="sale-section-header"><span className="sale-note">#{item.number} · {item.kind==='DIRECT'?'Venda':'Comanda'}</span><Status value={orderStatus(item)}/></div><h3>{item.name}</h3><p>{item.table?.name||'Sem mesa'}</p><p className="sale-note">{formatDateTime(item.createdAt)}</p><div className="sale-section-header"><strong className="sale-card-total">{formatCurrency(item.total)}</strong><button type="button" className="sale-card-open" aria-label={(item.status==='OPEN'?'Abrir ':'Detalhes de ')+'#'+item.number+' '+item.name} disabled={busy} onClick={()=>view(item.id)}>{item.status==='OPEN'?'Abrir':'Detalhes'}</button></div></article>)
        :rows.map(item=><TableCard key={item.id} table={item} total={tableTotals[item.order?.id]} controls={controls} busy={busy} blocked={blocked} onView={()=>view(item.order.id)} onEdit={()=>openModal('table',item)} onOpen={()=>openModal('open',item)}/>)}
      </div>}
      <PaginacaoLista page={page} hasMore={hasMore} loading={loading} onPageChange={setPage}/>
    </>}
    {modal==='open'&&<OpenForm table={table} busy={busy} error={error} onClose={()=>setModal(null)} onSave={data=>request('open',data)}/>}
    {modal==='table'&&<TableForm table={table} busy={busy} error={error} onClose={()=>setModal(null)} onSave={data=>run(()=>table?service.updateTable(table.id,data,csrf):service.createTable(data,csrf))}/>}
    {modal==='close'&&order&&<Checkout order={order} busy={busy} canFiado={controls.fiado} canDiscount={controls.discount}
      canRent={controls.rentalClose}
      canRentalBill={controls.rentalBill}
      canReceive={controls.rentalReceive}
      error={error} onClose={()=>setModal(null)} onSave={data=>request('close',data,order.id)}/>}
    {modal==='transfer'&&order&&table&&<TransferForm order={order} item={table} busy={busy} error={error} onClose={()=>setModal(null)} onSave={data=>request('transfer',data,order.id)}/>}
    {['reverse','reopen'].includes(modal)&&order&&<CorrectionForm key={order.id+modal} order={order} kind={modal==='reopen'?'REOPEN':'REVERSE'} busy={busy} error={error} onClose={()=>setModal(null)} onSave={data=>request('correct',data,order.id)}/>}
    {modal==='cancel'&&order&&<Modal title="Cancelar comanda aberta" busy={busy} onClose={()=>setModal(null)}><form className="sale-form" onSubmit={e=>{e.preventDefault();request('cancel',{expectedVersion:order.version},order.id);}}><p>Os itens permanecerão no histórico. Não haverá nova cobrança nem baixa de estoque.</p>
    {order.reservationId&&<p>A reserva e eventuais cobranças do aluguel serão preservadas.</p>}<ErrorMessage error={error}/><Actions busy={busy} onClose={()=>setModal(null)} label="Confirmar cancelamento"/></form></Modal>}
  </div>;
}
