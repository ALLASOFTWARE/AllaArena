import test from 'node:test';
import assert from 'node:assert/strict';
import { equalSplit, checkoutData, saleCents, saleDecimal } from '../frontend/src/utils/comandas.js';
const clientId='e4ce5310-d3d1-444c-a76f-32f799b580f3';
test('comandas UI: divide igualmente e preserva todos os centavos',()=>{
  assert.deepEqual(equalSplit('10,00',3),['3.34','3.33','3.33']);
  assert.deepEqual(equalSplit('0,02',2),['0.01','0.01']);
  assert.throws(()=>equalSplit('0,02',3));
  assert.equal(saleDecimal(saleCents('9999999999999999,99')),'9999999999999999.99');
});
test('comandas UI: pagamento misto, rateio e saldo fiado explícito',()=>{
  const actual=checkoutData([
    {name:'Avulso',amount:'6,00',payments:[{method:'CASH',amount:'2,00',tenderedAmount:'5,00'},{method:'PIX',amount:'4,00'}]},
    {clientId,amount:'5,00',fiado:true,payments:[]},
  ],'11,00',true);
  assert.equal(actual.paid,'6.00');
  assert.equal(actual.debt,'5.00');
  assert.equal(actual.shares[0].payments[0].tenderedAmount,'5.00');
  assert.equal(actual.shares[1].clientId,clientId);
});
test('comandas UI: não permite fiado anônimo, sem autorização ou rateio divergente',()=>{
  const share={clientId,amount:'5,00',fiado:true,payments:[]};
  assert.throws(()=>checkoutData([{...share,clientId:null}],'5.00',true),/cliente cadastrado/);
  assert.throws(()=>checkoutData([share],'5.00',false),/cliente cadastrado/);
  assert.throws(()=>checkoutData([{...share,fiado:false}],'5.00',true),/cliente cadastrado/);
  assert.throws(()=>checkoutData([share],'7.00',true),/rateio/);
  assert.throws(()=>checkoutData([share,share],'10.00',true),/uma vez/);
  assert.throws(()=>checkoutData([{...share,payments:[{method:'CASH',amount:'5',tenderedAmount:'2'}]}],'5',true),/inferior/);
  assert.deepEqual(checkoutData([],'0.00',false),{shares:[],paid:'0.00',debt:'0.00'});
});
