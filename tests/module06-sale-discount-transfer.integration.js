import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDatabase} from '../src/config/database.js';
import {loadConfig} from '../src/config/env.js';
import {createArena} from '../src/services/plataformaArenaService.js';
import {createPlan} from '../src/services/planoService.js';
import {assignSubscription} from '../src/services/assinaturaService.js';
import {createCashRegister,openCashSession} from '../src/services/caixaService.js';
import {receivePayment} from '../src/services/pagamentoService.js';
import {reversePayment} from '../src/services/estornoService.js';
import {getCharge,createManualCharge} from '../src/services/cobrancaService.js';
import * as stock from '../src/services/produtoService.js';
import * as sale from '../src/services/comandaService.js';

const rollback=new Error('Rollback sintético de correção');
test('desconto e transferência: autorização individual, histórico, estoque, rateio líquido e reabertura',async()=>{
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
      const customer=await tx.client.create({data:{arenaId:actor.arenaId,name:'Cliente',creditLimit:'100.00'}});
      const category=await stock.createCategory(db,actor,{name:'Bebidas'});
      let product=await stock.createProduct(db,actor,{name:'Água',categoryId:category.id,unit:'UN',salePrice:'4.00',minimumStock:'1',initialStock:'10',operationKey:randomUUID()});
      const register=await createCashRegister(db,actor,{name:'Caixa'});
      const session=await openCashSession(db,actor,{cashRegisterId:register.id,openingAmount:'0',openingKey:randomUUID()});
      let a=await sale.openOrder(db,actor,{kind:'TAB',name:'Origem',operationKey:randomUUID()});
      let b=await sale.openOrder(db,actor,{kind:'TAB',name:'Destino',operationKey:randomUUID()});
      const foreign=await sale.openOrder(db,other,{kind:'TAB',operationKey:randomUUID()});
      a=await sale.addItem(db,actor,a.id,{productId:product.id,quantity:'4',expectedVersion:a.version,operationKey:randomUUID()});
      const originalItem=a.items[0].id;
      product=await stock.updateProduct(db,actor,product.id,{name:product.name,categoryId:category.id,unit:'UN',salePrice:'5.00',minimumStock:'1',active:true,expectedUpdatedAt:product.updatedAt.toISOString()});
      const role=await tx.role.findUniqueOrThrow({where:{arenaId_kind:{arenaId:actor.arenaId,kind:'WAITER'}}});
      const waiter=await tx.user.create({data:{arenaId:actor.arenaId,roleId:role.id,name:'Garçom',email:'waiter-'+suffix+'@example.invalid',passwordHash:'sintetico'}});
      const operator={arenaId:actor.arenaId,userId:waiter.id};
      await tx.rolePermission.createMany({data:['sales.read','sales.close'].map(permission=>({arenaId:actor.arenaId,roleId:role.id,permission})),skipDuplicates:true});
      const transfer={itemId:originalItem,destinationOrderId:b.id,quantity:'1.500',expectedVersion:a.version,expectedDestinationVersion:b.version,operationKey:randomUUID()};
      await assert.rejects(sale.transferItem(db,operator,a.id,transfer),/Acesso negado/);
      await assert.rejects(sale.transferItem(db,actor,a.id,{...transfer,destinationOrderId:foreign.id}),/não encontrada/);
      await assert.rejects(sale.transferItem(db,actor,a.id,{...transfer,destinationOrderId:a.id}),/outra comanda/);
      await assert.rejects(sale.transferItem(db,actor,a.id,{...transfer,expectedDestinationVersion:b.version+1}),/alterada/);
      await assert.rejects(sale.transferItem(db,actor,a.id,{...transfer,quantity:'5'}),/superior/);
      await tx.userPermission.create({data:{arenaId:actor.arenaId,userId:waiter.id,permission:'sales.transfer',allowed:true}});
      a=await sale.transferItem(db,operator,a.id,transfer);
      b=await sale.getOrder(db,actor,b.id);
      assert.equal(a.total,'10.00');assert.equal(b.total,'6.00');
      assert.equal(a.items[0].quantity,'2.500');assert.equal(b.items[0].quantity,'1.500');
      assert.equal(b.items[0].unitPrice,'4.00');
      assert.equal((await sale.transferItem(db,operator,a.id,transfer)).version,a.version);
      await assert.rejects(sale.transferItem(db,operator,a.id,{...transfer,quantity:'1'}),/Chave de operação/);
      // Full transfer of the remaining line leaves its historical row inactive.
      a=await sale.transferItem(db,actor,a.id,{...transfer,quantity:'2.500',expectedVersion:a.version,expectedDestinationVersion:b.version,operationKey:randomUUID()});
      b=await sale.getOrder(db,actor,b.id);
      assert.equal(a.total,'0.00');assert.equal(a.items.length,0);
      assert.equal(b.total,'16.00');assert.equal(b.items.length,2);
      assert.equal(await tx.salesItemTransfer.count({where:{arenaId:actor.arenaId}}),2);
      assert.equal((await stock.getProduct(db,actor,product.id)).stockQuantity,'10.000');
      assert.equal(await tx.charge.count({where:{arenaId:actor.arenaId}}),0);
      assert.equal(await tx.payment.count({where:{arenaId:actor.arenaId}}),0);
      const close={expectedVersion:b.version,operationKey:randomUUID(),discount:{kind:'PERCENT',value:'25',reason:'Desconto aprovado'},shares:[
        {name:'Avulso',amount:'5',payments:[{method:'PIX',amount:'5'}]},
        {clientId:customer.id,amount:'7',payments:[],fiado:true},
      ]};
      await assert.rejects(sale.closeOrder(db,operator,b.id,close),/Desconto não autorizado/);
      await assert.rejects(sale.closeOrder(db,actor,b.id,{...close,discount:{kind:'FIXED',value:'20',reason:'Teste'}}),/não exceder/);
      await assert.rejects(sale.closeOrder(db,actor,b.id,{...close,shares:[]}),/rateio/);
      b=await sale.closeOrder(db,actor,b.id,close);
      assert.equal(b.grossTotal,'16.00');assert.equal(b.discountAmount,'4.00');assert.equal(b.discountRate,'25.00');assert.equal(b.total,'12.00');
      assert.equal((await sale.closeOrder(db,actor,b.id,close)).id,b.id);
      assert.equal((await stock.getProduct(db,actor,product.id)).stockQuantity,'6.000');
      assert.equal((await getCharge(db,actor,b.shares.find(s=>s.clientId===customer.id).chargeId)).outstandingAmount,'7.00');
      await assert.rejects(sale.transferItem(db,actor,b.id,{...transfer,itemId:b.items[0].id,destinationOrderId:a.id,expectedVersion:b.version,expectedDestinationVersion:a.version,operationKey:randomUUID()}),/não está aberta/);
      const preview=await sale.getCorrectionPreview(db,actor,b.id);
      assert.equal(preview.refundedAmount,'5.00');assert.equal(preview.canceledDebt,'7.00');
      const reopened=await sale.correctOrder(db,actor,b.id,{kind:'REOPEN',reason:'Teste reabertura',expectedVersion:b.version,operationKey:randomUUID(),expectedRefundHash:preview.refundHash,keepTable:false,sessionId:session.id});
      assert.equal(reopened.total,'16.00');assert.equal(reopened.discountAmount,'0.00');
      assert.equal((await stock.getProduct(db,actor,product.id)).stockQuantity,'10.000');
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL DEFERRED');
      // A grant to an individual waiter allows a fully discounted close even without a cash session.
      a=await sale.addItem(db,actor,a.id,{productId:product.id,quantity:'1',expectedVersion:a.version,operationKey:randomUUID()});
      const complimentary={expectedVersion:a.version,operationKey:randomUUID(),discount:{kind:'FIXED',value:'5.00',reason:'Cortesia'},shares:[]};
      await assert.rejects(sale.closeOrder(db,operator,a.id,complimentary),/Desconto não autorizado/);
      await tx.userPermission.create({data:{arenaId:actor.arenaId,userId:waiter.id,permission:'sales.discount',allowed:true}});
      const gratis=await sale.closeOrder(db,operator,a.id,complimentary);
      assert.equal(gratis.total,'0.00');assert.equal(gratis.grossTotal,'5.00');assert.equal(gratis.shares.length,0);
      assert.equal(gratis.payments.length,0);
      assert.equal((await stock.getProduct(db,actor,product.id)).stockQuantity,'9.000');
      assert.equal(await tx.auditEvent.count({where:{arenaId:actor.arenaId,action:'TRANSFER'}}),2);
      assert.equal(await tx.auditEvent.count({where:{arenaId:actor.arenaId,action:'DISCOUNT'}}),2);
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
      throw rollback;
    },{isolationLevel:'ReadCommitted',timeout:60000}),error=>error===rollback);
  } finally { await database.$disconnect(); }
});
