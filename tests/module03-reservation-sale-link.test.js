import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {parseSaleOpen} from '../src/validators/comandaValidator.js';

test('reserva vinculada exige versão e conserva identificação no servidor',()=>{
  const base={
    kind:'TAB',
    operationKey:randomUUID(),
    reservationId:randomUUID(),
    expectedReservationVersion:1,
  };

  assert.equal(parseSaleOpen(base).reservationId,base.reservationId);
  assert.equal(parseSaleOpen(base).expectedReservationVersion,1);

  assert.throws(()=>parseSaleOpen({...base,kind:'DIRECT'}));
  assert.throws(()=>parseSaleOpen({...base,clientId:randomUUID()}));
  assert.throws(()=>parseSaleOpen({...base,name:'Outro cliente'}));
  assert.throws(()=>parseSaleOpen({...base,expectedReservationVersion:0}));
  assert.throws(()=>parseSaleOpen({...base,reservationId:null}));
  assert.throws(()=>parseSaleOpen({...base,amount:'20.00'}));

  const normal=parseSaleOpen({
    kind:'TAB',operationKey:randomUUID(),
  });

  assert.equal(Object.hasOwn(normal,'reservationId'),false);
});
