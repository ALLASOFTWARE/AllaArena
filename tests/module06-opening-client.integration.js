import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDatabase} from '../src/config/database.js';
import {loadConfig} from '../src/config/env.js';
import {createArena} from '../src/services/plataformaArenaService.js';
import {createPlan} from '../src/services/planoService.js';
import {assignSubscription} from '../src/services/assinaturaService.js';
import {createCashRegister,openCashSession} from '../src/services/caixaService.js';
import {openingParticipant,checkoutData} from '../frontend/src/utils/comandas.js';
import * as stock from '../src/services/produtoService.js';
import * as sale from '../src/services/comandaService.js';

const rollback=new Error('Rollback sintético de correção');
test('abertura: cliente opcional persistido, permissões, isolamento e correção sem motivo',async()=>{
  assert.equal(process.env.NODE_ENV,'test');
  const config=loadConfig();
  const database=createDatabase(config.databaseUrl);
  try {
    const [dest]=await database.$queryRaw`SELECT current_database() AS db, current_user AS username, host(inet_server_addr()) AS address`;
    assert.equal(dest.db,'alla_arena_test');
    assert.equal(dest.username,'arena_test');
    assert.equal(dest.address,'127.0.0.1');
    await assert.rejects(database.$transaction(async tx=>{
      const db=new Proxy(tx,{get(target,key){
        if(key==='$transaction') return fn=>fn(tx);
        const value=target[key]; return typeof value==='function'?value.bind(target):value;
      }});
      const suffix=randomUUID();
      const platform=await tx.platformUser.create({data:{name:'Teste vendas',email:suffix+'@example.invalid',passwordHash:'sintetico'}});
      const plan=await createPlan(db,platform.id,{name:'Plano '+suffix,amount:'100.00',trialDays:0,toleranceDays:0,userLimit:10,courtLimit:5});
      async function arena(n){
        const result=await createArena(db,platform.id,{name:'Venda '+n,slug:'sale-'+n+'-'+suffix,ownerName:'Dono',ownerEmail:n+'-'+suffix+'@example.invalid',ownerPassword:'Senha sintética exclusiva de teste'});
        await assignSubscription(db,platform.id,result.arena.id,{versionId:plan.versions[0].id,status:'ACTIVE'});
        return {arenaId:result.arena.id,userId:result.owner.id};
      }
      const actor=await arena('a'),other=await arena('b');
      const customer=await tx.client.create({data:{arenaId:actor.arenaId,name:'Cliente da abertura',creditLimit:'100.00'}});
      const foreign=await tx.client.create({data:{arenaId:other.arenaId,name:'Cliente externo'}});
      const inactive=await tx.client.create({data:{arenaId:actor.arenaId,name:'Inativo',active:false}});
      const role=await tx.role.findUniqueOrThrow({where:{arenaId_kind:{arenaId:actor.arenaId,kind:'WAITER'}}});
      const waiter=await tx.user.create({data:{arenaId:actor.arenaId,roleId:role.id,name:'Garçom',email:'waiter-'+suffix+'@example.invalid',passwordHash:'sintetico'}});
      const operator={arenaId:actor.arenaId,userId:waiter.id};
      await tx.rolePermission.createMany({data:['sales.read','sales.open'].map(permission=>({arenaId:actor.arenaId,roleId:role.id,permission})),skipDuplicates:true});
      const lookup=await sale.listSaleClients(db,operator,{search:'Cliente da abertura'});
      assert.deepEqual(lookup.clients,[{id:customer.id,name:customer.name}]);
      assert.ok(!(await sale.listSaleClients(db,operator)).clients.some(c=>c.id===foreign.id||c.id===inactive.id));
      const open={kind:'TAB',clientId:customer.id,operationKey:randomUUID()};
      await assert.rejects(sale.openOrder(db,operator,{...open,clientId:foreign.id}),/Cliente não encontrado/);
      await assert.rejects(sale.openOrder(db,operator,{...open,clientId:inactive.id}),/Cliente inativo/);
      let order=await sale.openOrder(db,operator,open);
      assert.equal(order.openingClientId,customer.id);assert.equal(order.openingName,customer.name);
      assert.equal(order.openingClient.id,customer.id);
      assert.equal(order.name,customer.name);
      assert.equal((await sale.openOrder(db,operator,open)).id,order.id);
      await assert.rejects(sale.openOrder(db,operator,{...open,clientId:null}),/Chave de operação/);
      const unchanged=await sale.getOrder(db,actor,order.id);
      assert.equal(openingParticipant(unchanged).clientId,customer.id);
      const anon=await sale.openOrder(db,actor,{kind:'TAB',operationKey:randomUUID()});
      assert.equal(anon.openingClientId,null);assert.equal(anon.openingName,null);
      const named=await sale.openOrder(db,actor,{kind:'TAB',name:'Grupo do João',operationKey:randomUUID()});
      assert.deepEqual(openingParticipant(named),{clientId:null,clientName:'',name:'Grupo do João'});
      // Cadastro vinculado não cria dívida nem estoque/caixa antes do fechamento.
      assert.equal(await tx.charge.count({where:{arenaId:actor.arenaId}}),0);
      assert.equal(await tx.payment.count({where:{arenaId:actor.arenaId}}),0);
      const category=await stock.createCategory(db,actor,{name:'Bebidas'});
      const product=await stock.createProduct(db,actor,{name:'Água',categoryId:category.id,unit:'UN',salePrice:'4.00',minimumStock:'1',initialStock:'10',operationKey:randomUUID()});
      order=await sale.addItem(db,actor,order.id,{productId:product.id,quantity:'2',expectedVersion:order.version,operationKey:randomUUID()});
      assert.equal(openingParticipant(order).clientId,customer.id);
      const register=await createCashRegister(db,actor,{name:'Caixa'});
      const session=await openCashSession(db,actor,{cashRegisterId:register.id,openingAmount:'0',openingKey:randomUUID()});
      const share={...openingParticipant(order),amount:'6.00',payments:[{method:'PIX',amount:'6.00'}],fiado:false};
      const prepared=checkoutData([share],'6.00',false);
      const closed=await sale.closeOrder(db,actor,order.id,{expectedVersion:order.version,operationKey:randomUUID(),discount:{kind:'FIXED',value:'2.00'},shares:prepared.shares});
      assert.equal(closed.shares[0].clientId,customer.id);assert.equal(closed.total,'6.00');
      assert.match(closed.discountReason,/motivo não informado/);
      const preview=await sale.getCorrectionPreview(db,actor,closed.id);
      const reopened=await sale.correctOrder(db,actor,closed.id,{kind:'REOPEN',expectedVersion:closed.version,operationKey:randomUUID(),expectedRefundHash:preview.refundHash,keepTable:false,sessionId:session.id});
      assert.equal(reopened.openingClientId,customer.id);assert.equal(reopened.openingName,customer.name);
      assert.equal(openingParticipant(reopened).clientId,customer.id);
      assert.equal(reopened.total,'8.00');
      assert.match((await sale.getOrder(db,actor,closed.id)).correction.reason,/motivo não informado/);
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL DEFERRED');
      // Inativação posterior não perde histórico; fechamento permite trocar a identificação.
      await tx.client.update({where:{arenaId_id:{arenaId:actor.arenaId,id:customer.id}},data:{active:false}});
      const historical=await sale.getOrder(db,actor,reopened.id);
      assert.equal(historical.openingClientId,customer.id);
      assert.deepEqual(openingParticipant(historical),{clientId:null,clientName:'',name:customer.name});
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
      throw rollback;
    },{isolationLevel:'ReadCommitted',timeout:60000}),error=>error===rollback);
  } finally { await database.$disconnect(); }
});
