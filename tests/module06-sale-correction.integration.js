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
test('correção integral: estoque, caixa, fiado, recebimento misto, reabertura e idempotência',async()=>{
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
      const table=await sale.createTable(db,actor,{name:'Mesa 1'});
      const category=await stock.createCategory(db,actor,{name:'Bebidas'});
      const product=await stock.createProduct(db,actor,{name:'Água',categoryId:category.id,unit:'UN',salePrice:'4.00',minimumStock:'1',initialStock:'10',operationKey:randomUUID()});
      const register=await createCashRegister(db,actor,{name:'Caixa'});
      const session=await openCashSession(db,actor,{cashRegisterId:register.id,openingAmount:'0',openingKey:randomUUID()});
      let order=await sale.openOrder(db,actor,{kind:'TAB',tableId:table.id,operationKey:randomUUID()});
      order=await sale.addItem(db,actor,order.id,{productId:product.id,quantity:'3',expectedVersion:order.version,operationKey:randomUUID()});
      const closed=await sale.closeOrder(db,actor,order.id,{expectedVersion:order.version,operationKey:randomUUID(),shares:[
        {name:'Avulso',amount:'4',payments:[{method:'CASH',amount:'4'}]},
        {clientId:customer.id,amount:'8',payments:[],fiado:true},
      ]});
      const debt=closed.shares.find(s=>s.clientId===customer.id);
      assert.equal((await stock.getProduct(db,actor,product.id)).stockQuantity,'7.000');
      const initial=await sale.getCorrectionPreview(db,actor,order.id);
      assert.equal(initial.refundedAmount,'4.00');
      assert.equal(initial.canceledDebt,'8.00');
      assert.equal(initial.tableAvailable,true);
      const outside=await createManualCharge(db,actor,{clientId:customer.id,description:'Outra cobrança',amount:'5.00',competenceDate:'2026-12-21',operationKey:randomUUID()});
      const mixed=await receivePayment(db,actor,{sessionId:session.id,method:'PIX',amount:'7',tenderedAmount:'7',changeAmount:'0',operationKey:randomUUID(),
        allocations:[{chargeId:debt.chargeId,amount:'2'},{chargeId:outside.id,amount:'5'}]});
      const data={kind:'REOPEN',reason:'Quantidade incorreta',expectedVersion:closed.version,operationKey:randomUUID(),expectedRefundHash:initial.refundHash,keepTable:true,sessionId:session.id};
      await assert.rejects(sale.correctOrder(db,actor,order.id,data),/Recebimentos alterados/);
      await assert.rejects(sale.getCorrectionPreview(db,other,order.id),/não encontrada/);
      const waiterRole=await tx.role.findUniqueOrThrow({where:{arenaId_kind:{arenaId:actor.arenaId,kind:'WAITER'}}});
      const waiter=await tx.user.create({data:{arenaId:actor.arenaId,roleId:waiterRole.id,name:'Garçom',email:'waiter-'+suffix+'@example.invalid',passwordHash:'sintetico'}});
      await tx.rolePermission.create({data:{arenaId:actor.arenaId,roleId:waiterRole.id,permission:'sales.read'}});
      await assert.rejects(sale.getCorrectionPreview(db,{arenaId:actor.arenaId,userId:waiter.id},order.id),/Acesso negado/);
      const preview=await sale.getCorrectionPreview(db,actor,order.id);
      assert.equal(preview.refundedAmount,'6.00');
      assert.equal(preview.canceledDebt,'6.00');
      const occupied=await sale.openOrder(db,actor,{kind:'TAB',tableId:table.id,operationKey:randomUUID()});
      await assert.rejects(sale.correctOrder(db,actor,order.id,{...data,expectedRefundHash:preview.refundHash}),/Mesa indisponível/);
      assert.equal(await tx.salesCorrection.count({where:{arenaId:actor.arenaId}}),0);
      const correct={...data,expectedRefundHash:preview.refundHash,keepTable:false};
      const replacement=await sale.correctOrder(db,actor,order.id,correct);
      assert.notEqual(replacement.id,order.id);
      assert.equal(replacement.status,'OPEN');
      assert.equal(replacement.tableId,null);
      assert.equal(replacement.total,'12.00');
      assert.deepEqual(replacement.items.map(i=>[i.productId,i.quantity,i.unitPrice]),closed.items.map(i=>[i.productId,i.quantity,i.unitPrice]));
      assert.equal(replacement.reopenedFrom.order.id,order.id);
      const original=await sale.getOrder(db,actor,order.id);
      assert.equal(original.status,'CLOSED');
      assert.equal(original.correction.kind,'REOPEN');
      assert.equal(original.correction.refundedAmount,'6.00');
      assert.equal(original.correction.replacement.id,replacement.id);
      assert.equal((await sale.correctOrder(db,actor,order.id,correct)).id,replacement.id);
      await assert.rejects(sale.correctOrder(db,actor,order.id,{...correct,reason:'Outro motivo'}),/Chave de operação/);
      await assert.rejects(sale.correctOrder(db,actor,order.id,{...correct,operationKey:randomUUID()}),/não está disponível/);
      assert.equal((await stock.getProduct(db,actor,product.id)).stockQuantity,'10.000');
      for(const share of closed.shares) {
        const charge=await getCharge(db,actor,share.chargeId);
        assert.equal(charge.status,'CANCELED');assert.equal(charge.paidAmount,'0.00');assert.equal(charge.outstandingAmount,'0.00');
      }
      assert.equal((await getCharge(db,actor,outside.id)).paidAmount,'5.00');
      const refunds=await tx.paymentReversal.findMany({where:{arenaId:actor.arenaId,saleCorrectionId:original.correction.id},include:{allocations:true}});
      assert.equal(refunds.length,2);
      assert.equal(refunds.find(r=>r.paymentId===mixed.id).amount.toFixed(2),'2.00');
      assert.equal(refunds.find(r=>r.paymentId===mixed.id).allocations[0].chargeId,debt.chargeId);
      assert.equal((await sale.listOrders(db,actor,{status:'CORRECTED'})).orders[0].id,order.id);
      assert.ok(!(await sale.listOrders(db,actor,{status:'CLOSED'})).orders.some(r=>r.id===order.id));
      // Force deferred constraints before further modifying the replacement.
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL DEFERRED');
      await sale.cancelOrder(db,actor,occupied.id,{expectedVersion:occupied.version,operationKey:randomUUID()});
      const edited=await sale.updateItem(db,actor,replacement.id,replacement.items[0].id,{quantity:'1',expectedVersion:replacement.version});
      const finished=await sale.closeOrder(db,actor,edited.id,{expectedVersion:edited.version,operationKey:randomUUID(),shares:[{clientId:customer.id,amount:'4',payments:[],fiado:true}]});
      assert.equal((await stock.getProduct(db,actor,product.id)).stockQuantity,'9.000');
      const noCash=await sale.getCorrectionPreview(db,actor,finished.id);
      assert.equal(noCash.refundedAmount,'0.00');
      const reversed=await sale.correctOrder(db,actor,finished.id,{kind:'REVERSE',reason:'Cancelamento',expectedVersion:finished.version,operationKey:randomUUID(),expectedRefundHash:noCash.refundHash,keepTable:false,sessionId:null});
      assert.equal(reversed.correction.kind,'REVERSE');
      assert.equal((await stock.getProduct(db,actor,product.id)).stockQuantity,'10.000');
      assert.equal(await tx.paymentReversal.count({where:{arenaId:actor.arenaId,saleCorrectionId:reversed.correction.id}}),0);
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
      throw rollback;
    },{isolationLevel:'ReadCommitted',timeout:60000}),error=>error===rollback);
  } finally { await database.$disconnect(); }
});
