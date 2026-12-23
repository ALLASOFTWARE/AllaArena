import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {parseSaleClose,parseSaleDiscount,calculateSaleDiscount,parseSaleTransfer,calculateTransferAmounts} from '../src/validators/comandaValidator.js';
import {checkoutDiscount,transferPreview,checkoutData} from '../frontend/src/utils/comandas.js';

test('desconto fixo e percentual calculam centavos exatos e permitem desconto integral',()=>{
  assert.deepEqual(calculateSaleDiscount('10.99',{kind:'PERCENT',value:'12.50',reason:'Fidelidade'}),{total:'9.62',discountAmount:'1.37',discountRate:'12.50',discountReason:'Fidelidade'});
  assert.equal(calculateSaleDiscount('0.05',{kind:'PERCENT',value:'50',reason:'Teste'}).total,'0.02');
  assert.equal(calculateSaleDiscount('10.00',{kind:'FIXED',value:'10',reason:'Cortesia'}).total,'0.00');
  assert.equal(calculateSaleDiscount('10.00').discountAmount,'0.00');
});
test('desconto rejeita valores não autorizados pelo contrato e excesso; motivo opcional',()=>{
  for(const value of ['0','-1','100.01',2.5]) assert.throws(()=>parseSaleDiscount({kind:'PERCENT',value,reason:'Teste'}));
  assert.match(parseSaleDiscount({kind:'FIXED',value:'1',reason:' '}).reason,/motivo não informado/);
  assert.throws(()=>parseSaleDiscount({kind:'FIXED',value:'1',reason:12}));
  assert.throws(()=>parseSaleDiscount({kind:'FIXED',value:'1',reason:'Teste',actorId:randomUUID()}));
  assert.throws(()=>calculateSaleDiscount('1',{kind:'FIXED',value:'2',reason:'Teste'}));
  assert.throws(()=>calculateSaleDiscount('0.01',{kind:'PERCENT',value:'1',reason:'Teste'}));
  const basic={expectedVersion:1,operationKey:randomUUID(),shares:[]};
  assert.ok(!Object.hasOwn(parseSaleClose(basic),'discount'));
  assert.equal(parseSaleClose({...basic,discount:{kind:'PERCENT',value:'100',reason:'Cortesia'}}).discount.value,'100.00');
});
test('transferência valida as duas versões e a quantidade; divide por item com arredondamento exato',()=>{
  const input={itemId:randomUUID(),destinationOrderId:randomUUID(),quantity:'1.25',expectedVersion:2,expectedDestinationVersion:3,operationKey:randomUUID()};
  assert.equal(parseSaleTransfer(input).quantity,'1.250');
  for(const patch of [{quantity:'0'},{quantity:1.25},{expectedDestinationVersion:0},{arenaId:randomUUID()},{amount:'0'}]) assert.throws(()=>parseSaleTransfer({...input,...patch}));
  assert.deepEqual(calculateTransferAmounts('3.00','2.000','1.250'),{remaining:'0.750',sourceAmountBefore:'6.00',sourceAmountAfter:'2.25',destinationAmount:'3.75'});
  assert.equal(calculateTransferAmounts('3.00','2.000','2.000').sourceAmountAfter,'0.00');
  assert.throws(()=>calculateTransferAmounts('3.00','2.000','2.001'));
});
test('interface usa o total líquido e revela diferença de arredondamento em transferências fracionadas',()=>{
  const discount=checkoutDiscount('10.99','PERCENT','12,50','Teste');
  assert.equal(discount.total,'9.62');
  assert.equal(discount.discountAmount,'1.37');
  assert.equal(checkoutData([{name:'Pessoa',amount:'9,62',payments:[{method:'PIX',amount:'9,62'}]}],discount.total,false).paid,'9.62');
  assert.deepEqual(checkoutData([],checkoutDiscount('10','FIXED','10','Cortesia').total,false),{shares:[],paid:'0.00',debt:'0.00'});
  assert.equal(transferPreview({quantity:'1.000',unitPrice:'0.01',amount:'0.01'},'0,5').difference,1n);
  assert.throws(()=>transferPreview({quantity:'1.000',unitPrice:'1.00',amount:'1.00'},'2'));
});
