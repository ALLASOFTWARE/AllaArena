import {stockQuantity,stockMilli,stockDecimal} from './estoque.js';
import { moneyToDecimal } from './financeiro.js';

export function saleCents(value,allowZero=true) {
  const [whole,fraction]=moneyToDecimal(String(value??''),{allowZero}).split('.');
  return BigInt(whole)*100n+BigInt(fraction);
}
export function saleDecimal(value) {
  if(typeof value!=='bigint'||value<0n||value>999999999999999999n) throw new Error('Valor monetário inválido.');
  return String(value/100n)+'.'+String(value%100n).padStart(2,'0');
}
export function equalSplit(value,count) {
  const total=saleCents(value);
  if(!Number.isSafeInteger(count)||count<1||count>30||total<BigInt(count)) throw new Error('O total é insuficiente para essa quantidade de participantes.');
  const base=total/BigInt(count);
  const remainder=total%BigInt(count);
  return Array.from({length:count},(_,i)=>saleDecimal(base+(BigInt(i)<remainder?1n:0n)));
}
export function checkoutData(shares,total,canFiado) {
  let allocated=0n,paid=0n,debt=0n;
  const usedClients=new Set();
  const prepared=shares.map((share,index)=>{
    const amount=saleCents(share.amount,false);
    allocated+=amount;
    if(share.clientId&&usedClients.has(share.clientId)) throw new Error('Selecione cada cliente apenas uma vez.');
    if(share.clientId) usedClients.add(share.clientId);
    let received=0n;
    const payments=share.payments.map(payment=>{
      if(!['CASH','PIX','DEBIT_CARD','CREDIT_CARD'].includes(payment.method)) throw new Error('Selecione a forma de pagamento do participante '+(index+1)+'.');
      const value=saleCents(payment.amount,false);
      const tendered=payment.tenderedAmount&&payment.method==='CASH'?saleCents(payment.tenderedAmount,false):value;
      if(tendered<value) throw new Error('Dinheiro recebido inferior ao valor do pagamento.');
      received+=value;
      return {method:payment.method,amount:saleDecimal(value),tenderedAmount:saleDecimal(tendered)};
    });
    if(received>amount) throw new Error('Pagamento excede o valor do participante '+(index+1)+'.');
    const outstanding=amount-received;
    if(outstanding>0n&&(!canFiado||!share.clientId||!share.fiado)) throw new Error('O saldo não pago exige cliente cadastrado e confirmação de fiado.');
    paid+=received;debt+=outstanding;
    return {clientId:share.clientId||null,name:share.clientId?null:share.name?.trim()||null,amount:saleDecimal(amount),payments,fiado:outstanding>0n};
  });
  if(allocated!==saleCents(total)) throw new Error('O rateio precisa somar o total da comanda.');
  return {shares:prepared,paid:saleDecimal(paid),debt:saleDecimal(debt)};
}

export function checkoutDiscount(gross,kind,value,reason='') {
  if(!['FIXED','PERCENT'].includes(kind)) throw new Error('Tipo de desconto inválido.');
  const numeric=saleCents(value,false),total=saleCents(gross);
  if(kind==='PERCENT'&&numeric>10000n) throw new Error('Informe até 100%.');
  if(reason!=null&&(typeof reason!=='string'||reason.trim().length>500||reason.includes('\0'))) throw new Error('Motivo inválido.');
  const amount=kind==='PERCENT'?(total*numeric+5000n)/10000n:numeric;
  if(amount<=0n||amount>total) throw new Error('Desconto deve ser positivo e não exceder o total.');
  return {input:{kind,value:saleDecimal(numeric),reason:reason?.trim()||null},discountAmount:saleDecimal(amount),total:saleDecimal(total-amount)};
}
export function transferPreview(item,value) {
  const quantity=stockQuantity(value,{allowZero:false});
  const before=stockMilli(item.quantity), moved=stockMilli(quantity);
  if(moved>before) throw new Error('Quantidade superior à disponível no item.');
  const price=saleCents(item.unitPrice);
  const remaining=before-moved;
  const sourceAmount=(price*remaining+500n)/1000n;
  const destinationAmount=(price*moved+500n)/1000n;
  const difference=sourceAmount+destinationAmount-saleCents(item.amount);
  return {quantity,remaining:stockDecimal(remaining),sourceAmount:saleDecimal(sourceAmount),destinationAmount:saleDecimal(destinationAmount),difference};
}

// Vínculo da abertura é uma sugestão editável: nunca lança fiado por conta própria.
// Cliente inativo não é pré-vinculado; o nome histórico continua disponível.
export function openingParticipant(order) {
  if(order.openingClient?.active&&order.openingClient.id===order.openingClientId) {
    return {clientId:order.openingClient.id,clientName:order.openingClient.name,name:''};
  }
  return {clientId:null,clientName:'',name:order.openingName??''};
}

export function rentalCheckoutData(snapshot,draft,{
  canFiado,canReceive,
}) {
  if(!snapshot) return {
    input:null,paid:'0.00',debt:'0.00',
  };

  const balance=saleCents(snapshot.outstandingAmount);

  if(balance===0n) return {
    input:{fingerprint:snapshot.fingerprint},
    paid:'0.00',debt:'0.00',
  };

  if(snapshot.clientId&&draft.clientId&&
     snapshot.clientId!==draft.clientId) {
    throw new Error('O cliente do aluguel não pode ser alterado.');
  }

  const clientId=snapshot.clientId||draft.clientId;

  if(!clientId) {
    throw new Error('Selecione um cliente cadastrado para o aluguel.');
  }

  if(!['full','partial','later'].includes(draft.mode)) {
    throw new Error('Selecione como deseja cobrar o aluguel.');
  }

  const paid=draft.mode==='full'?balance:
    draft.mode==='partial'?saleCents(draft.amount,false):0n;

  if(draft.mode==='partial'&&paid>=balance) {
    throw new Error('O pagamento parcial deve ser menor que o saldo do aluguel.');
  }

  const debt=balance-paid;

  if(debt>0n&&!canFiado) {
    throw new Error('Fiado do aluguel não autorizado.');
  }

  let payment=null;

  if(paid>0n) {
    if(!canReceive) throw new Error('Recebimento do aluguel não autorizado.');

    if(!['CASH','PIX','DEBIT_CARD','CREDIT_CARD'].includes(draft.method)) {
      throw new Error('Selecione a forma de pagamento do aluguel.');
    }

    const tendered=draft.method==='CASH'&&draft.tenderedAmount
      ?saleCents(draft.tenderedAmount,false):paid;

    if(tendered<paid) {
      throw new Error('Dinheiro entregue inferior ao pagamento do aluguel.');
    }

    payment={
      method:draft.method,
      amount:saleDecimal(paid),
      tenderedAmount:saleDecimal(tendered),
    };
  }

  return {
    paid:saleDecimal(paid),
    debt:saleDecimal(debt),
    input:{
      fingerprint:snapshot.fingerprint,
      clientId,
      payment,
      fiado:debt>0n,
    },
  };
}

export function saleQuantityInput(value) {
  let input = String(value ?? '').trim();

  if (input.endsWith(',') || input.endsWith('.')) {
    input = input.slice(0, -1);
  }

  const [whole, decimals] = stockQuantity(input).split('.');
  const fraction = decimals.replace(/0+$/, '');

  return fraction ? whole + ',' + fraction : whole;
}

export function stepSaleQuantity(value, delta) {
  if (delta !== 1 && delta !== -1) {
    throw new Error('Incremento inválido.');
  }

  const normalized = saleQuantityInput(value || '0');
  const current = stockMilli(stockQuantity(normalized));
  const next = current + BigInt(delta) * 1000n;

  if (next <= 0n) {
    return current > 0n ? normalized : '1';
  }

  return saleQuantityInput(stockDecimal(next));
}
