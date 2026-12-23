import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {parseSaleOpen,parseSaleCorrection,parseSaleDiscount} from '../src/validators/comandaValidator.js';
import {parseCashManualMovement} from '../src/validators/caixaValidator.js';
import {parseChargeCancellation} from '../src/validators/cobrancaValidator.js';
import {openingParticipant,checkoutData,checkoutDiscount} from '../frontend/src/utils/comandas.js';

test('abertura permite cliente cadastrado, nome avulso ou nenhuma identificação',()=>{
  const id=randomUUID(), base={kind:'TAB',operationKey:randomUUID()};
  const empty=parseSaleOpen(base);
  assert.equal(empty.name,null);
  assert.ok(!Object.hasOwn(empty,'clientId')); // hash original preservado
  assert.equal(parseSaleOpen({...base,clientId:id}).clientId,id);
  assert.equal(parseSaleOpen({...base,name:' João '}).name,'João');
  assert.throws(()=>parseSaleOpen({...base,clientId:id,name:'Outro nome'}));
  assert.throws(()=>parseSaleOpen({...base,clientId:'inválido'}));
  assert.throws(()=>parseSaleOpen({...base,openingName:'Abuso'}));
});
test('cliente da abertura pré-selecionado no rateio, nome avulso sem fiado automático',()=>{
  const id=randomUUID(), order={openingClientId:id,openingName:'João',openingClient:{id,name:'João da Silva',active:true}};
  assert.deepEqual(openingParticipant(order),{clientId:id,clientName:'João da Silva',name:''});
  assert.deepEqual(openingParticipant({...order,openingClient:{id,name:'João',active:false}}),{clientId:null,clientName:'',name:'João'});
  assert.deepEqual(openingParticipant({name:'Mesa 1'}),{clientId:null,clientName:'',name:''});
  assert.equal(openingParticipant({openingName:'Grupo do João'}).name,'Grupo do João');
  const share={...openingParticipant(order),amount:'10',payments:[],fiado:false};
  assert.throws(()=>checkoutData([share],'10',true),/confirmação de fiado/);
  assert.equal(checkoutData([{...share,payments:[{method:'PIX',amount:'10'}]}],'10',true).shares[0].clientId,id);
});
test('motivos opcionais aceitam ausência ou branco e rejeitam tipos inválidos',()=>{
  const key=randomUUID(), movement={type:'SUPPLY',amount:'10',operationKey:key},
    correction={kind:'REOPEN',expectedVersion:1,operationKey:key,expectedRefundHash:'a'.repeat(64),keepTable:false,sessionId:null};
  for(const reason of [undefined,null,'','  ']){
    assert.match(parseCashManualMovement({...movement,reason}).reason,/motivo não informado/);
    assert.match(parseCashManualMovement({...movement,type:'WITHDRAWAL',reason}).reason,/motivo não informado/);
    assert.match(parseChargeCancellation({cancelKey:key,cancelReason:reason}).cancelReason,/motivo não informado/);
    assert.match(parseSaleCorrection({...correction,reason}).reason,/motivo não informado/);
    assert.match(parseSaleDiscount({kind:'FIXED',value:'1',reason}).reason,/motivo não informado/);
    assert.equal(checkoutDiscount('10','FIXED','1',reason).input.reason,null);
  }
  assert.equal(parseCashManualMovement({...movement,reason:' Troco '}).reason,'Troco');
  assert.equal(parseChargeCancellation({cancelKey:key,cancelReason:' Erro '}).cancelReason,'Erro');
  assert.throws(()=>parseCashManualMovement({...movement,reason:true}));
  assert.throws(()=>parseChargeCancellation({cancelKey:key,cancelReason:true}));
  assert.throws(()=>parseSaleCorrection({...correction,reason:true}));
  assert.throws(()=>checkoutDiscount('10','FIXED','1',true));
});
