import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateItemAmount,parseSaleOpen,parseSaleAddItem,parseSaleItemUpdate,parseSaleClose,parseOrderQuery } from '../src/validators/comandaValidator.js';
const id='a9f9fbb0-89e4-4b25-b7c6-80c219f6c0e9';
const key='sales_test_01';
test('comanda: centavos e milésimos exatos; arredonda cada linha uma vez',()=>{
  assert.equal(calculateItemAmount('3.50','2.125'),'7.44');
  assert.equal(calculateItemAmount('0.01','0.500'),'0.01');
  assert.equal(calculateItemAmount('0.01','0.499'),'0.00');
  assert.throws(()=>calculateItemAmount('9999999999999999.99','2'));
});
test('comanda: não recebe ator, arena, preço, total ou mesa em venda direta',()=>{
  assert.throws(()=>parseSaleOpen({kind:'DIRECT',tableId:id,operationKey:key}));
  assert.throws(()=>parseSaleOpen({kind:'TAB',operationKey:key,arenaId:id}));
  const base={productId:id,quantity:'1.125',expectedVersion:1,operationKey:key};
  assert.equal(parseSaleAddItem(base).quantity,'1.125');
  assert.throws(()=>parseSaleAddItem({...base,unitPrice:'0.01'}));
  assert.throws(()=>parseSaleAddItem({...base,quantity:'0'}));
  assert.equal(parseSaleItemUpdate({quantity:'0',expectedVersion:1}).quantity,'0.000');
  assert.throws(()=>parseSaleItemUpdate({quantity:'2',expectedVersion:'1'}));
});
test('comanda: pagamento misto, troco e fiado explícito',()=>{
  const base={expectedVersion:3,operationKey:key,shares:[{clientId:id,amount:'10.00',fiado:true,payments:[{method:'CASH',amount:'3',tenderedAmount:'5'},{method:'PIX',amount:'2'}]}]};
  const [s]=parseSaleClose(base).shares;
  assert.equal(s.paidAtClose,'5.00');
  assert.equal(s.outstanding,'5.00');
  assert.equal(s.payments[0].changeAmount,'2.00');
  assert.throws(()=>parseSaleClose({...base,shares:[{...base.shares[0],clientId:null}]}),/cliente cadastrado/);
  assert.throws(()=>parseSaleClose({...base,shares:[{...base.shares[0],fiado:false}]}),/Confirme/);
  assert.throws(()=>parseSaleClose({...base,shares:[{...base.shares[0],payments:[{method:'PIX',amount:'3',tenderedAmount:'4'}]}]}),/Troco/);
  assert.throws(()=>parseSaleClose({...base,shares:[{...base.shares[0],payments:[{method:'PIX',amount:'11'}]}]}),/excede/);
  assert.throws(()=>parseSaleClose({...base,shares:[base.shares[0],base.shares[0]]}),/única participação/);
  assert.equal(parseSaleClose({...base,shares:[]}).shares.length,0);
});
test('comanda: pagamento anônimo integral e filtros',()=>{
  const result=parseSaleClose({expectedVersion:1,operationKey:key,shares:[{name:'Avulso',amount:'4',payments:[{method:'DEBIT_CARD',amount:'4'}]}]});
  assert.equal(result.shares[0].outstanding,'0.00');
  assert.throws(()=>parseOrderQuery({arenaId:id}));
  assert.throws(()=>parseOrderQuery({status:'OTHER'}));
});
