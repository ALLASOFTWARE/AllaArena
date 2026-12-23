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
import {getCharge} from '../src/services/cobrancaService.js';
import * as stock from '../src/services/produtoService.js';
import * as sale from '../src/services/comandaService.js';

const rollback=new Error('Rollback sintético de comandas');
test('comandas: venda, mesa, rateio, fiado, caixa, preço histórico, estoque e isolamento',async()=>{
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
      const customer=await tx.client.create({data:{arenaId:actor.arenaId,name:'Cliente',creditLimit:'5.00'}});
      const external=await tx.client.create({data:{arenaId:other.arenaId,name:'Outra arena'}});
      const table=await sale.createTable(db,actor,{name:'Mesa 1'});
      const category=await stock.createCategory(db,actor,{name:'Bebidas'});
      let product=await stock.createProduct(db,actor,{name:'Água',categoryId:category.id,unit:'UN',salePrice:'3.50',minimumStock:'1',initialStock:'7',operationKey:randomUUID()});
      const open={kind:'TAB',tableId:table.id,operationKey:randomUUID()};
      let order=await sale.openOrder(db,actor,open);
      assert.equal((await sale.openOrder(db,actor,open)).id,order.id);
      await assert.rejects(sale.openOrder(db,actor,{...open,operationKey:randomUUID()}),/comanda aberta/);
      await assert.rejects(sale.getOrder(db,other,order.id),/não encontrada/);
      await assert.rejects(sale.updateTable(db,actor,table.id,{name:table.name,active:false,expectedUpdatedAt:table.updatedAt.toISOString()}),/comanda aberta/);
      const add={productId:product.id,quantity:'2',expectedVersion:order.version,operationKey:randomUUID()};
      order=await sale.addItem(db,actor,order.id,add);
      assert.equal(order.total,'7.00');
      assert.equal((await sale.addItem(db,actor,order.id,add)).items.length,1);
      await assert.rejects(sale.updateItem(db,actor,order.id,order.items[0].id,{quantity:'3',expectedVersion:add.expectedVersion}),/alterada/);
      product=await stock.updateProduct(db,actor,product.id,{name:product.name,categoryId:category.id,unit:'UN',salePrice:'4.00',minimumStock:'1',active:true,expectedUpdatedAt:product.updatedAt.toISOString()});
      order=await sale.addItem(db,actor,order.id,{productId:product.id,quantity:'1',expectedVersion:order.version,operationKey:randomUUID()});
      assert.equal(order.total,'11.00');
      assert.deepEqual(order.items.map(i=>i.unitPrice).sort(),['3.50','4.00']);
      assert.equal((await stock.getProduct(db,actor,product.id)).stockQuantity,'7.000');
      const close={expectedVersion:order.version,operationKey:randomUUID(),shares:[
        {name:'Avulso',amount:'6',payments:[{method:'CASH',amount:'2',tenderedAmount:'5'},{method:'PIX',amount:'4'}]},
        {clientId:customer.id,amount:'5',payments:[],fiado:true},
      ]};
      await assert.rejects(sale.closeOrder(db,actor,order.id,close),/Abra seu caixa/);
      const register=await createCashRegister(db,actor,{name:'Caixa'});
      const session=await openCashSession(db,actor,{cashRegisterId:register.id,openingAmount:'0',openingKey:randomUUID()});
      await assert.rejects(sale.closeOrder(db,actor,order.id,{...close,shares:[{clientId:customer.id,amount:'11',payments:[],fiado:true}]}),/Limite de fiado/);
      await assert.rejects(sale.closeOrder(db,actor,order.id,{...close,shares:[close.shares[0],{...close.shares[1],clientId:external.id}]}),/Cliente não encontrado/);
      assert.equal(await tx.charge.count({where:{arenaId:actor.arenaId}}),0);
      order=await sale.closeOrder(db,actor,order.id,close);
      assert.equal(order.status,'CLOSED');
      assert.equal(order.payments.length,2);
      assert.equal(order.shares.length,2);
      assert.equal((await sale.closeOrder(db,actor,order.id,close)).id,order.id);
      assert.equal((await stock.getProduct(db,actor,product.id)).stockQuantity,'4.000');
      assert.equal(await tx.stockMovement.count({where:{arenaId:actor.arenaId,kind:'SALE',saleOrderId:order.id}}),1);
      assert.equal(await tx.payment.count({where:{arenaId:actor.arenaId,saleOrderId:order.id}}),2);
      assert.equal((await sale.listTables(db,actor)).tables[0].order,null);
      const debt=order.shares.find(s=>s.clientId===customer.id);
      assert.equal((await getCharge(db,actor,debt.chargeId)).outstandingAmount,'5.00');
      const paidAnonymous=order.shares.find(s=>!s.clientId);
      const cash=order.payments.find(p=>p.method==='CASH');
      await assert.rejects(reversePayment(db,actor,cash.id,{sessionId:session.id,operationKey:randomUUID(),allocations:[{chargeId:paidAnonymous.chargeId,amount:'1'}]}),/fluxo da comanda/);
      await receivePayment(db,actor,{sessionId:session.id,method:'PIX',amount:'5',tenderedAmount:'5',changeAmount:'0',operationKey:randomUUID(),allocations:[{chargeId:debt.chargeId,amount:'5'}]});
      assert.equal((await getCharge(db,actor,debt.chargeId)).outstandingAmount,'0.00');
      assert.equal((await stock.getProduct(db,actor,product.id)).stockQuantity,'4.000');
      let direct=await sale.openOrder(db,actor,{kind:'DIRECT',operationKey:randomUUID()});
      direct=await sale.addItem(db,actor,direct.id,{productId:product.id,quantity:'5',expectedVersion:direct.version,operationKey:randomUUID()});
      assert.equal(direct.stockWarnings[0].stockQuantity,'-1.000');
      const directClose={expectedVersion:direct.version,operationKey:randomUUID(),shares:[{amount:'20',payments:[{method:'DEBIT_CARD',amount:'20'}]}]};
      await stock.setPolicy(db,actor,{allowNegativeStock:false});
      await assert.rejects(sale.closeOrder(db,actor,direct.id,directClose),/Estoque insuficiente/);
      await stock.setPolicy(db,actor,{allowNegativeStock:true});
      direct=await sale.closeOrder(db,actor,direct.id,directClose);
      assert.equal(direct.negativeStock[0].stockQuantity,'-1.000');
      assert.equal((await stock.getProduct(db,actor,product.id)).stockQuantity,'-1.000');
      const canceled=await sale.openOrder(db,actor,{kind:'TAB',tableId:table.id,operationKey:randomUUID()});
      assert.equal((await sale.cancelOrder(db,actor,canceled.id,{expectedVersion:canceled.version,operationKey:randomUUID()})).status,'CANCELED');
      assert.equal(await tx.payment.count({where:{arenaId:actor.arenaId,saleOrderId:canceled.id}}),0);
      const waiterRole=await tx.role.findUniqueOrThrow({where:{arenaId_kind:{arenaId:actor.arenaId,kind:'WAITER'}}});
      const waiter=await tx.user.create({data:{arenaId:actor.arenaId,roleId:waiterRole.id,name:'Garçom',email:'waiter-'+suffix+'@example.invalid',passwordHash:'sintetico'}});
      const limited={arenaId:actor.arenaId,userId:waiter.id};
      await assert.rejects(sale.listOrders(db,limited),/Acesso negado/);
      await tx.rolePermission.create({data:{arenaId:actor.arenaId,roleId:waiterRole.id,permission:'sales.read'}});
      assert.ok((await sale.listOrders(db,limited,{status:'ALL'})).orders.length>=3);
      await assert.rejects(sale.openOrder(db,limited,{kind:'TAB',operationKey:randomUUID()}),/Acesso negado/);
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
      throw rollback;
    },{isolationLevel:'ReadCommitted',timeout:60000}),error=>error===rollback);
  } finally { await database.$disconnect(); }
});
