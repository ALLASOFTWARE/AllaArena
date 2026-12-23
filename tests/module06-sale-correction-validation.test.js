import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSaleCorrection,parseOrderQuery} from '../src/validators/comandaValidator.js';

const base={kind:'REOPEN',reason:' Corrigir quantidade ',expectedVersion:3,
  operationKey:'correction_test_01',expectedRefundHash:'a'.repeat(64),keepTable:true,
  sessionId:'a9f9fbb0-89e4-4b25-b7c6-80c219f6c0e9'};

test('correção: motivo opcional; versão, prévia e chave obrigatórias',()=>{
  assert.equal(parseSaleCorrection(base).reason,'Corrigir quantidade');
  assert.match(parseSaleCorrection({...base,reason:''}).reason,/motivo não informado/);
  assert.match(parseSaleCorrection({...base,reason:null}).reason,/motivo não informado/);
  for(const patch of [{reason:true},{reason:'x'.repeat(501)},{expectedVersion:0},
    {operationKey:'x'},{expectedRefundHash:'x'},{keepTable:'true'},{kind:'CANCEL'}])
    assert.throws(()=>parseSaleCorrection({...base,...patch}));
});
test('correção: não confia em valor, ator, arena, pagamentos ou estoque enviados pelo navegador',()=>{
  for(const field of ['actorId','arenaId','refunds','amount','stock','saleCorrectionId','replacementOrderId'])
    assert.throws(()=>parseSaleCorrection({...base,[field]:'x'}));
  assert.throws(()=>parseSaleCorrection({...base,kind:'REVERSE'}));
  assert.equal(parseSaleCorrection({...base,kind:'REVERSE',keepTable:false,sessionId:null}).sessionId,null);
  assert.equal(parseOrderQuery({status:'CORRECTED'}).status,'CORRECTED');
});

import {planSaleRefunds} from '../src/utils/correcaoVenda.js';
function allocation(paymentId,chargeId,method,amount,reversed='0.00') {
  return {paymentId,chargeId,amount,payment:{id:paymentId,method},reversals:[{amount:reversed}]};
}
test('correção: devolve somente valor líquido das alocações selecionadas, preservando centavos',()=>{
  const a=allocation('p1','c1','PIX','3.01','1.00');
  const b=allocation('p1','c2','PIX','0.99');
  const c=allocation('p2','c3','CASH','2.00','2.00');
  const d=allocation('p3','c1','CASH','1.23');
  const plan=planSaleRefunds('v1','10.00',[a,b,c,d]);
  assert.equal(plan.refundedAmount,'4.23');
  assert.equal(plan.canceledDebt,'5.77');
  assert.deepEqual(plan.payments[0].allocations,[{chargeId:'c1',amount:'2.01'},{chargeId:'c2',amount:'0.99'}]);
  assert.equal(plan.payments.length,2);
  assert.equal(planSaleRefunds('v1','10.00',[d,c,b,a]).refundHash,plan.refundHash);
  assert.notEqual(planSaleRefunds('v1','10.00',[a,b,c]).refundHash,plan.refundHash);
  assert.throws(()=>planSaleRefunds('v1','1.00',[a]),/inconsistentes/);
});
