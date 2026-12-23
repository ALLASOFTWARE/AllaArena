import {createHash} from 'node:crypto';
import {moneyToCents,centsToMoney} from '../validators/caixaValidator.js';
import {allocationBalance} from '../services/paymentBalanceService.js';

// Recebe somente as alocações das cobranças da venda, já selecionadas sob lock.
export function planSaleRefunds(orderId, totalAmount, allocations) {
  const groups=new Map(), methods=new Map();
  let total=0n;
  const ordered=[...allocations].sort((a,b)=>a.paymentId.localeCompare(b.paymentId)||a.chargeId.localeCompare(b.chargeId));
  for(const allocation of ordered) {
    const net=allocationBalance(allocation).net;
    if(net===0n) continue;
    const {id,method}=allocation.payment;
    const group=groups.get(id)??{paymentId:id,method,allocations:[]};
    group.allocations.push({chargeId:allocation.chargeId,amount:centsToMoney(net)});
    groups.set(id,group);
    methods.set(method,(methods.get(method)??0n)+net);
    total+=net;
  }
  const balance=moneyToCents(totalAmount)-total;
  if(balance<0n) throw new Error('Recebimentos da venda inconsistentes');
  const payments=[...groups.values()];
  return {payments,refundHash:createHash('sha256').update(JSON.stringify({orderId,payments})).digest('hex'),
    refundedAmount:centsToMoney(total),refunds:[...methods].map(([method,amount])=>({method,amount:centsToMoney(amount)})),
    canceledDebt:centsToMoney(balance)};
}
