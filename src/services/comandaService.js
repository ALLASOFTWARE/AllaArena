import {settleRental,planRentalRefund,executeRentalRefund} from './reservaComandaFinanceiroService.js';
import { reservationCheckout } from './reservaComandaFinanceiroService.js';

import { createHash, randomUUID } from 'node:crypto';
import * as v from '../validators/comandaValidator.js';
import { centsToMoney, moneyToCents } from '../validators/caixaValidator.js';
import { quantityMilli, decimalMilli } from '../validators/produtoValidator.js';
import { withFinancialTransaction, loadFinancialActor, auditFinancialOperation } from './financeiroAccessService.js';
import { requireOperationalSubscription } from './assinaturaService.js';
import { requireFiadoCapacity } from './fiadoService.js';
import { paginationOptions, paginatedResult } from '../utils/pagination.js';
import { listProducts } from './produtoService.js';
import { planSaleRefunds } from '../utils/correcaoVenda.js';
import { reversePaymentInTransaction } from './estornoService.js';
import { parsePaymentReversal } from '../validators/estornoValidator.js';

import { reservationForOpening } from './reservaComandaService.js';

export class SaleError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function fail(status,message) { throw new SaleError(status,message); }
const scoped = (actor,id) => ({ arenaId_id: {arenaId: actor.arenaId,id} });
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const correctionSelect = {
  id:true, kind:true, reason:true, refundedAmount:true, rentalRefundedAmount:true, rentalReversalId:true, createdAt:true,
  replacement:{select:{id:true,number:true}}, actor:{select:{name:true}},
};
const correctionIncludes = {
  correction:{select:correctionSelect},
  reopenedFrom:{select:{order:{select:{id:true,number:true}}}},
};
const transferSelect={
  id:true,quantity:true,createdAt:true,destinationAmount:true,
  sourceOrder:{select:{id:true,number:true,name:true}},
  destinationOrder:{select:{id:true,number:true,name:true}},
  sourceItem:{select:{productName:true,unit:true}},actor:{select:{name:true}},
};
const reservationSelect = {
  id:true,
  date:true,
  startMinute:true,
  endMinute:true,
  amount:true,
  court:{select:{id:true,name:true}},
};

const orderInclude = {
  reservation:{select:reservationSelect},
  outgoingTransfers:{select:transferSelect,orderBy:[{createdAt:'desc'},{id:'desc'}],take:20},
  incomingTransfers:{select:transferSelect,orderBy:[{createdAt:'desc'},{id:'desc'}],take:20},
  ...correctionIncludes,
  openingClient:{select:{id:true,name:true,active:true}},
  table: { select: {id:true,name:true} },
  creator: { select: {id:true,name:true} },
  closer: { select: {id:true,name:true} },
  items: { where: {active:true}, orderBy:[{createdAt:'asc'},{id:'asc'}] },
  shares: { orderBy:[{createdAt:'asc'},{id:'asc'}], include: { origin:{select:{charges:{select:{id:true}}}} } },
  payments: { orderBy:[{createdAt:'asc'},{id:'asc'}], select:{id:true,method:true,amount:true,tenderedAmount:true,changeAmount:true,payerClientId:true,payerName:true} },
  movements: { select:{productId:true,quantity:true} },
};
function serialize(row) {
  const {operationKey,requestHash,finishKey,finishHash,items,shares,payments,movements,outgoingTransfers,incomingTransfers,...fields} = row;
  return {
    ...fields,
    rentalBalanceAtClose:row.rentalBalanceAtClose?.toFixed(2)??null,
    rentalPaidAtClose:row.rentalPaidAtClose?.toFixed(2)??null,

    ...(row.reservation ? {
      reservation:{
        ...row.reservation,
        date:row.reservation.date.toISOString().slice(0,10),
        amount:row.reservation.amount.toFixed(2),
      }
    } : {}),
    total:row.total.toFixed(2),discountAmount:row.discountAmount.toFixed(2),discountRate:row.discountRate?.toFixed(2)??null,
    grossTotal:centsToMoney(moneyToCents(row.total.toString())+moneyToCents(row.discountAmount.toString())),
    ...(row.correction ? {correction:{...row.correction,
      consumptionRefundedAmount:row.correction.refundedAmount.toFixed(2),
      rentalRefundedAmount:row.correction.rentalRefundedAmount?.toFixed(2)??'0.00',
      refundedAmount:centsToMoney(
        moneyToCents(row.correction.refundedAmount.toFixed(2))+
        moneyToCents(row.correction.rentalRefundedAmount?.toFixed(2)??'0.00')
      )}}:{}),
    ...(outgoingTransfers&&incomingTransfers?{transfers:[...outgoingTransfers,...incomingTransfers].sort((a,b)=>b.createdAt-a.createdAt||b.id.localeCompare(a.id)).slice(0,20).map(t=>({...t,quantity:t.quantity.toFixed(3),destinationAmount:t.destinationAmount.toFixed(2)}))}:{}),
    ...(items ? {items:items.map(({operationKey,requestHash,...item})=>({...item,quantity:item.quantity.toFixed(3),unitPrice:item.unitPrice.toFixed(2),amount:item.amount.toFixed(2)}))}:{}),
    ...(shares ? {shares:shares.map(({origin,...share})=>({...share,amount:share.amount.toFixed(2),paidAtClose:share.paidAtClose.toFixed(2),chargeId:origin.charges[0]?.id,outstandingAtClose:centsToMoney(moneyToCents(share.amount.toString())-moneyToCents(share.paidAtClose.toString()))}))}:{}),
    ...(payments ? {payments:payments.map(p=>({...p,amount:p.amount.toFixed(2),tenderedAmount:p.tenderedAmount.toFixed(2),changeAmount:p.changeAmount.toFixed(2)}))}:{}),
    ...(movements ? {movements:movements.map(m=>({...m,quantity:m.quantity.toFixed(3)}))}:{}),
  };
}
async function write(db,actor,permission,fn,options) {
  return withFinancialTransaction(db,actor,[permission],async(tx,ctx)=>{
    if(!ctx.permissions.includes('sales.read')) fail(403,'Acesso negado');
    return fn(tx,ctx);
  },options);
}
async function row(db,actor,id) {
  const order = await db.salesOrder.findUnique({where:scoped(actor,id),include:orderInclude});
  if(!order) fail(404,'Comanda não encontrada');
  return order;
}
async function detail(db,actor,id) {
  const order=await row(db,actor,id);
  const saved=serialize(order);
  if(order.status!=='OPEN') return saved;
  const policy=await db.arena.findUniqueOrThrow({where:{id:actor.arenaId},select:{allowNegativeStock:true}});
  const quantities=new Map();
  for(const item of order.items) {
    if(item.itemKind==='DAY_USE') continue;
    const previous=quantities.get(item.productId)??{name:item.productName,quantity:0n};
    previous.quantity+=quantityMilli(item.quantity.toString());
    quantities.set(item.productId,previous);
  }
  const stockWarnings=[];
  for(const [productId,group] of quantities) {
    const balance=await db.stockMovement.aggregate({where:{arenaId:actor.arenaId,productId},_sum:{quantity:true}});
    const next=quantityMilli(balance._sum.quantity?.toString()??'0')-group.quantity;
    if(next<0n) stockWarnings.push({productId,name:group.name,stockQuantity:decimalMilli(next),blocked:!policy.allowNegativeStock});
  }
  const rental = order.reservationId
    ? await reservationCheckout(
        db,actor,order.reservationId,fail
      )
    : null;

  return {
    ...saved,
    stockWarnings,
    ...(rental ? {rental} : {}),
  };
}
function ensureOpen(order,expectedVersion) {
  if(order.status!=='OPEN') fail(409,'Comanda não está aberta');
  if(order.version!==expectedVersion) fail(409,'Comanda alterada. Atualize os dados');
}
async function subscription(db,actor) { await requireOperationalSubscription(db,actor.arenaId); }
async function totalAfterChange(db,actor,id) {
  const total = await db.salesOrderItem.aggregate({where:{arenaId:actor.arenaId,orderId:id,active:true},_sum:{amount:true}});
  return centsToMoney(moneyToCents(total._sum.amount?.toString() ?? '0'));
}
async function checkTableName(db,actor,name,exclude) {
  const existing = await db.diningTable.findFirst({where:{arenaId:actor.arenaId,name:{equals:name,mode:'insensitive'},...(exclude?{id:{not:exclude}}:{})}});
  if(existing) fail(409,'Mesa já cadastrada');
}
export async function listTables(db,actor,input={}) {
  const q=v.parseSalesSearch(input);
  await loadFinancialActor(db,actor,['sales.read']);
  const rows=await db.diningTable.findMany({where:{arenaId:actor.arenaId,...(q.search?{name:{contains:q.search,mode:'insensitive'}}:{})},include:{orders:{where:{status:'OPEN'},select:{id:true,number:true,name:true}}},orderBy:[{name:'asc'},{id:'asc'}],...paginationOptions(q.page)});
  return paginatedResult(rows.map(({orders,...table})=>({...table,order:orders[0]??null})),q.page,'tables');
}
export async function createTable(db,actor,input) {
  const data=v.parseTableCreate(input);
  return write(db,actor,'tables.manage',async tx=>{
    await subscription(tx,actor);
    await checkTableName(tx,actor,data.name);
    const table=await tx.diningTable.create({data:{arenaId:actor.arenaId,...data}});
    await auditFinancialOperation(tx,actor,'CREATE','DiningTable',table.id);
    return table;
  });
}
export async function updateTable(db,actor,id,input) {
  id=v.saleId(id);
  const {expectedUpdatedAt,...data}=v.parseTableUpdate(input);
  return write(db,actor,'tables.manage',async tx=>{
    await subscription(tx,actor);
    const found=await tx.diningTable.findUnique({where:scoped(actor,id)});
    if(!found) fail(404,'Mesa não encontrada');
    if(found.updatedAt.toISOString()!==expectedUpdatedAt) fail(409,'Mesa alterada. Atualize os dados');
    await checkTableName(tx,actor,data.name,id);
    if(!data.active && await tx.salesOrder.count({where:{arenaId:actor.arenaId,tableId:id,status:'OPEN'}})) fail(409,'Mesa possui comanda aberta');
    const table=await tx.diningTable.update({where:scoped(actor,id),data});
    await auditFinancialOperation(tx,actor,'UPDATE','DiningTable',id);
    return table;
  });
}
export async function listOrders(db,actor,input={}) {
  const q=v.parseOrderQuery(input);
  await loadFinancialActor(db,actor,['sales.read']);
  const search=q.search;
  const number=search && /^\d{1,9}$/.test(search)?Number(search):null;
  const where={arenaId:actor.arenaId,...(q.status==='ALL'?{}:q.status==='CORRECTED'?{correction:{isNot:null}}:q.status==='CLOSED'?{status:'CLOSED',correction:{is:null}}:{status:q.status}),...(q.kind==='ALL'?{}:{kind:q.kind}),
    ...(search?{OR:[{name:{contains:search,mode:'insensitive'}},{table:{is:{name:{contains:search,mode:'insensitive'}}}},...(number?[{number}]:[])]}:{})};
  const rows=await db.salesOrder.findMany({where,include:{...correctionIncludes,reservation:{select:reservationSelect},table:{select:{id:true,name:true}},creator:{select:{id:true,name:true}}},orderBy:[{createdAt:'desc'},{id:'desc'}],...paginationOptions(q.page)});
  return paginatedResult(rows.map(serialize),q.page,'orders');
}
export async function getOrder(db,actor,id) {
  await loadFinancialActor(db,actor,['sales.read']);
  return detail(db,actor,v.saleId(id));
}
// Catálogo preserva a autorização de produtos.read.
export async function listSaleProducts(db,actor,input={}) {
  await loadFinancialActor(db,actor,['sales.read']);
  const q=v.parseSalesSearch(input);
  return listProducts(db,actor,{page:String(q.page),search:q.search??'',status:'ACTIVE'});
}
// Consulta mínima de clientes, sem CPF, telefone, limite ou saldos.
export async function listSaleClients(db,actor,input={}) {
  const ctx=await loadFinancialActor(db,actor,['sales.open','sales.close']);
  if(!ctx.permissions.includes('sales.read')) fail(403,'Acesso negado');
  const q=v.parseSalesSearch(input);
  const rows=await db.client.findMany({where:{arenaId:actor.arenaId,active:true,...(q.search?{name:{contains:q.search,mode:'insensitive'}}:{})},select:{id:true,name:true},orderBy:[{name:'asc'},{id:'asc'}],...paginationOptions(q.page)});
  return paginatedResult(rows,q.page,'clients');
}
export async function getOwnCashSession(db,actor) {
  await loadFinancialActor(db,actor,['sales.close']);
  return db.cashSession.findFirst({where:{arenaId:actor.arenaId,operatorId:actor.userId,closedAt:null},select:{id:true,cashRegister:{select:{name:true}}}});
}
export async function openOrder(db,actor,input) {
  const data=v.parseSaleOpen(input);
  const requestHash=hash({...data,actorId:actor.userId});
  return write(db,actor,'sales.open',async(tx,ctx)=>{
    if(data.reservationId && !['reservations.read','courts.read']
      .every(p=>ctx.permissions.includes(p))) {
      fail(403,'Acesso negado');
    }
    const previous=await tx.salesOrder.findUnique({where:{arenaId_operationKey:{arenaId:actor.arenaId,operationKey:data.operationKey}}});
    if(previous) {
      if(previous.requestHash!==requestHash) fail(409,'Chave de operação já utilizada');
      return detail(tx,actor,previous.id);
    }
    await subscription(tx,actor);
    const reservation=await reservationForOpening(tx,actor,ctx,data,fail);
    const openingClientId=reservation?.clientId??data.clientId;
    let customer=null;
    if(openingClientId){
      customer=await tx.client.findUnique({where:scoped(actor,openingClientId),select:{id:true,name:true,active:true}});
      if(!customer) fail(404,'Cliente não encontrado');
      if(!customer.active) fail(409,'Cliente inativo');
    }
    if(customer&&data.name) fail(400,'Escolha um cliente cadastrado ou informe um nome avulso');
    const openingName=customer?.name??reservation?.name??data.name??null;
    let table=null;
    if(data.tableId) {
      table=await tx.diningTable.findUnique({where:scoped(actor,data.tableId)});
      if(!table||!table.active) fail(409,'Mesa indisponível');
      if(await tx.salesOrder.count({where:{arenaId:actor.arenaId,tableId:table.id,status:'OPEN'}})) fail(409,'Mesa possui comanda aberta');
    }
    const last=await tx.salesOrder.aggregate({where:{arenaId:actor.arenaId},_max:{number:true}});
    const number=(last._max.number??0)+1;
    if(number>=2147483647) fail(409,'Limite de numeração excedido');
    const order=await tx.salesOrder.create({data:{arenaId:actor.arenaId,createdById:actor.userId,number,kind:data.kind,reservationId:reservation?.id??null,name:openingName?Array.from(openingName).slice(0,120).join(''):table?.name??(data.kind==='DIRECT'?'Venda direta':'Comanda '+number),openingClientId:customer?.id??null,openingName,note:data.note,tableId:data.tableId,operationKey:data.operationKey,requestHash}});
    await auditFinancialOperation(tx,actor,'CREATE','SalesOrder',order.id);
    return detail(tx,actor,order.id);
  });
}
function serializeDayUseSettings(arena) {
  return {
    price: arena.dayUsePrice?.toFixed(2) ?? null,
    version: arena.dayUseVersion,
  };
}

const dayUseSettingsSelect = {
  dayUsePrice: true,
  dayUseVersion: true,
};

export async function getDayUseSettings(db, actor) {
  await loadFinancialActor(db, actor, ['sales.read']);

  const arena = await db.arena.findUniqueOrThrow({
    where: { id: actor.arenaId },
    select: dayUseSettingsSelect,
  });

  return serializeDayUseSettings(arena);
}

export async function updateDayUseSettings(db, actor, input) {
  const data = v.parseDayUseSettings(input);

  return write(db, actor, 'arena.edit', async tx => {
    await subscription(tx, actor);

    const arena = await tx.arena.findUniqueOrThrow({
      where: { id: actor.arenaId },
      select: dayUseSettingsSelect,
    });

    if (arena.dayUseVersion !== data.expectedVersion) {
      fail(409, 'Preço do Day Use alterado. Atualize os dados');
    }

    const updated = await tx.arena.update({
      where: { id: actor.arenaId },
      data: {
        dayUsePrice: data.price,
        dayUseVersion: { increment: 1 },
      },
      select: dayUseSettingsSelect,
    });

    await auditFinancialOperation(
      tx, actor, 'UPDATE', 'Arena', actor.arenaId,
      'Preço padrão do Day Use: ' + (data.price ?? 'Desativado')
    );

    return serializeDayUseSettings(updated);
  });
}

export async function addDayUseItem(db, actor, id, input) {
  id = v.saleId(id);

  const data = v.parseDayUseAdd(input);

  const requestHash = hash({
    kind: 'DAY_USE',
    ...data,
    orderId: id,
    actorId: actor.userId,
  });

  return write(db, actor, 'sales.edit', async (tx, ctx) => {
    if (
      data.unitPriceOverride !== null &&
      !ctx.permissions.includes('sales.discount')
    ) {
      fail(403, 'Alteração de preço não autorizada');
    }

    const previous = await tx.salesOrderItem.findUnique({
      where: {
        arenaId_operationKey: {
          arenaId: actor.arenaId,
          operationKey: data.operationKey,
        },
      },
    });

    if (previous) {
      if (previous.requestHash !== requestHash) {
        fail(409, 'Chave de operação já utilizada');
      }

      return detail(tx, actor, id);
    }

    await subscription(tx, actor);

    const order = await row(tx, actor, id);
    ensureOpen(order, data.expectedVersion);

    const settings = await getDayUseSettings(tx, actor);

    if (settings.version !== data.expectedSettingsVersion) {
      fail(409, 'Preço do Day Use alterado. Atualize os dados');
    }

    if (settings.price === null) {
      fail(409, 'Configure o preço padrão do Day Use');
    }

    if (await tx.salesOrderItem.count({
      where: { arenaId: actor.arenaId, orderId: id },
    }) >= 200) {
      fail(409, 'Limite de itens da comanda atingido');
    }

    const unitPrice = data.unitPriceOverride ?? settings.price;

    const amount = v.calculateItemAmount(
      unitPrice, data.quantity
    );

    const total = centsToMoney(
      moneyToCents(order.total.toString()) +
      moneyToCents(amount)
    );

    const item = await tx.salesOrderItem.create({
      data: {
        arenaId: actor.arenaId,
        orderId: id,
        itemKind: 'DAY_USE',
        productName: 'Day Use',
        unit: 'pessoa',
        dayUseDate: data.date,
        dayUseStartMinute: data.startMinute,
        dayUseEndMinute: data.endMinute,
        unitPrice,
        quantity: data.quantity,
        amount,
        operationKey: data.operationKey,
        requestHash,
      },
    });

    await setOrderTotal(tx, actor, id, total);

    await auditFinancialOperation(
      tx, actor, 'CREATE', 'SalesOrderItem', item.id,
      'Day Use · ' + data.quantity + ' participante(s)'
        + ' · R$ ' + unitPrice + ' por pessoa'
    );

    return detail(tx, actor, id);
  });
}

async function setOrderTotal(tx,actor,orderId,total) {
  await tx.salesOrder.update({where:scoped(actor,orderId),data:{total,version:{increment:1}}});
}
export async function addItem(db,actor,id,input) {
  id=v.saleId(id);
  const data=v.parseSaleAddItem(input);
  const requestHash=hash({...data,orderId:id,actorId:actor.userId});
  return write(db,actor,'sales.edit',async tx=>{
    const previous=await tx.salesOrderItem.findUnique({where:{arenaId_operationKey:{arenaId:actor.arenaId,operationKey:data.operationKey}}});
    if(previous) {
      if(previous.requestHash!==requestHash) fail(409,'Chave de operação já utilizada');
      return detail(tx,actor,id);
    }
    await subscription(tx,actor);
    const order=await row(tx,actor,id);
    ensureOpen(order,data.expectedVersion);
    if(await tx.salesOrderItem.count({where:{arenaId:actor.arenaId,orderId:id}})>=200) fail(409,'Limite de itens da comanda atingido');
    const product=await tx.product.findUnique({where:scoped(actor,data.productId)});
    if(!product||!product.active) fail(409,'Produto indisponível');
    const unitPrice=product.salePrice.toFixed(2);
    const amount=v.calculateItemAmount(unitPrice,data.quantity);
    const total=centsToMoney(moneyToCents(order.total.toString())+moneyToCents(amount));
    const item=await tx.salesOrderItem.create({data:{arenaId:actor.arenaId,orderId:id,productId:product.id,productName:product.name,unit:product.unit,unitPrice,quantity:data.quantity,amount,operationKey:data.operationKey,requestHash}});
    await setOrderTotal(tx,actor,id,total);
    await auditFinancialOperation(tx,actor,'CREATE','SalesOrderItem',item.id);
    return detail(tx,actor,id);
  });
}
export async function updateItem(db,actor,id,itemId,input) {
  id=v.saleId(id); itemId=v.saleId(itemId);
  const data=v.parseSaleItemUpdate(input);
  return write(db,actor,'sales.edit',async tx=>{
    await subscription(tx,actor);
    const order=await row(tx,actor,id);
    ensureOpen(order,data.expectedVersion);
    const item=order.items.find(i=>i.id===itemId);
    if(!item) fail(404,'Item não encontrado');
    if (
      item.itemKind === 'DAY_USE' &&
      quantityMilli(data.quantity) % 1000n !== 0n
    ) {
      fail(400, 'Informe uma quantidade inteira de participantes');
    }

    const remove=quantityMilli(data.quantity)===0n;
    const amount=remove?item.amount.toFixed(2):v.calculateItemAmount(item.unitPrice.toFixed(2),data.quantity);
    const total=centsToMoney(moneyToCents(order.total.toString())-moneyToCents(item.amount.toString())+(remove?0n:moneyToCents(amount)));
    await tx.salesOrderItem.update({where:scoped(actor,itemId),data:remove?{active:false}:{quantity:data.quantity,amount}});
    await setOrderTotal(tx,actor,id,total);
    await auditFinancialOperation(tx,actor,remove?'CANCEL':'UPDATE','SalesOrderItem',itemId);
    return detail(tx,actor,id);
  });
}
function todayBrazil() {
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
  return new Date(parts.year+'-'+parts.month+'-'+parts.day+'T00:00:00.000Z');
}
async function validateStock(tx,actor,order) {
  const byProduct=new Map();
  for(const item of order.items) {
    if(item.itemKind==='DAY_USE') continue;
    const group=byProduct.get(item.productId)??{quantity:0n,unit:item.unit,name:item.productName};
    if(group.unit!==item.unit) fail(409,'Unidade de produto incompatível');
    group.quantity+=quantityMilli(item.quantity.toString());
    byProduct.set(item.productId,group);
  }
  const policy=await tx.arena.findUniqueOrThrow({where:{id:actor.arenaId},select:{allowNegativeStock:true}});
  for(const [productId,group] of byProduct) {
    const product=await tx.product.findUnique({where:scoped(actor,productId)});
    if(!product||product.unit!==group.unit) fail(409,'Unidade alterada: remova e adicione novamente '+group.name);
    const balance=await tx.stockMovement.aggregate({where:{arenaId:actor.arenaId,productId},_sum:{quantity:true}});
    const next=quantityMilli(balance._sum.quantity?.toString()??'0')-group.quantity;
    if(group.quantity>999999999999999999n||next< -999999999999999999n) fail(409,'Limite de estoque excedido');
    if(!policy.allowNegativeStock&&next<0n) fail(409,'Estoque insuficiente: '+group.name);
    group.next=next;
  }
  return byProduct;
}
async function checkFinish(tx,actor,id,data,kind) {
  const fingerprint=hash({kind,id,actorId:actor.userId,...data});
  const previous=await tx.salesOrder.findUnique({where:{arenaId_finishKey:{arenaId:actor.arenaId,finishKey:data.operationKey}}});
  if(previous) {
    if(previous.id!==id||previous.finishHash!==fingerprint) fail(409,'Chave de operação já utilizada');
    return {replay:previous.id};
  }
  await subscription(tx,actor);
  const order=await row(tx,actor,id);
  ensureOpen(order,data.expectedVersion);
  return {order,fingerprint};
}
async function finish(tx,actor,id,data,fingerprint,status,fields={}) {
  await tx.salesOrder.update({where:scoped(actor,id),data:{...fields,status,endedById:actor.userId,endedAt:new Date(),finishKey:data.operationKey,finishHash:fingerprint,version:{increment:1}}});
  await auditFinancialOperation(tx,actor,status==='CLOSED'?'CLOSE':'CANCEL','SalesOrder',id);
}
export async function cancelOrder(db,actor,id,input) {
  id=v.saleId(id);
  const data=v.parseSaleFinish(input);
  return write(db,actor,'sales.cancel',async tx=>{
    const result=await checkFinish(tx,actor,id,data,'CANCEL');
    if(result.replay) return detail(tx,actor,id);
    await finish(tx,actor,id,data,result.fingerprint,'CANCELED');
    return detail(tx,actor,id);
  });
}
export async function closeOrder(db,actor,id,input) {
  id=v.saleId(id);
  const data=v.parseSaleClose(input);
  return write(db,actor,'sales.close',async (tx,ctx)=>{
    if(data.discount&&!ctx.permissions.includes('sales.discount')) fail(403,'Desconto não autorizado');
    const result=await checkFinish(tx,actor,id,data,'CLOSE');
    if(result.replay) return detail(tx,actor,id);
    const {order,fingerprint}=result;
    if(!order.items.length&&!order.reservationId) fail(409,'Adicione itens antes de fechar');
    let price;
    try{price=v.calculateSaleDiscount(order.total.toFixed(2),data.discount);}catch(error){fail(409,error.message);}
    const total=moneyToCents(price.total);
    const portionTotal=data.shares.reduce((sum,share)=>sum+moneyToCents(share.amount),0n);
    if(portionTotal!==total) fail(409,'O rateio deve corresponder ao total da comanda');
    if(await totalAfterChange(tx,actor,id)!==order.total.toFixed(2)) fail(409,'Total da comanda inconsistente');
    const stock=await validateStock(tx,actor,order);
    const rentalFields = await settleRental(
      tx, actor, ctx, order, data.rental, fail
    );
    const hasPayment=data.shares.some(share=>share.payments.length);
    const session=hasPayment?await getOwnCashSession(tx,actor):null;
    if(hasPayment&&!session) fail(409,'Abra seu caixa para receber a venda');
    // Valida todas as participações antes de criar qualquer lançamento.
    const names=[];
    for(const share of data.shares) {
      let name=share.name??'Consumidor avulso';
      if(share.clientId) {
        let client=await tx.client.findUnique({where:scoped(actor,share.clientId),select:{id:true,name:true,active:true}});
        if(!client) fail(404,'Cliente não encontrado');
        if(!client.active) fail(409,'Cliente inativo');
        name=client.name;
        if(moneyToCents(share.outstanding)>0n) {
          if(!ctx.permissions.includes('sales.fiado')) fail(403,'Fiado não autorizado');
          await requireFiadoCapacity(tx,{arenaId:actor.arenaId,clientId:client.id,amount:share.outstanding});
        }
      }
      names.push(name);
    }
    const competenceDate=todayBrazil();
    const dayUseOnly =
      order.items.length > 0 &&
      order.items.every(item => item.itemKind === 'DAY_USE');

    const description=(dayUseOnly?'Day Use - ':'')+(order.kind==='DIRECT'?'Venda':'Comanda')+' #'+order.number+' - '+order.name;
    for(let i=0;i<data.shares.length;i++) {
      const share=data.shares[i];
      const origin=await tx.chargeOrigin.create({data:{arenaId:actor.arenaId,kind:'SALE',operationKey:'sale_'+randomUUID(),createdById:actor.userId}});
      const charge=await tx.charge.create({data:{
        arenaId:actor.arenaId,originId:origin.id,originKind:'SALE',clientId:share.clientId,debtorKey:share.clientId??'ANONYMOUS',category:dayUseOnly?'DAY_USE':'CONSUMPTION',description,amount:share.amount,competenceDate,
      }});
      await tx.salesOrderShare.create({data:{arenaId:actor.arenaId,orderId:id,originId:origin.id,clientId:share.clientId,name:names[i],amount:share.amount,paidAtClose:share.paidAtClose}});
      await auditFinancialOperation(tx,actor,'CREATE','Charge',charge.id);
      for(const payment of share.payments) {
        const movement=await tx.cashMovement.create({data:{
          arenaId:actor.arenaId,sessionId:session.id,actorId:actor.userId,type:'RECEIPT',method:payment.method,amount:payment.amount,description,operationKey:randomUUID(),
        }});
        const saved=await tx.payment.create({data:{
          arenaId:actor.arenaId,saleOrderId:id,sessionId:session.id,actorId:actor.userId,cashMovementId:movement.id,payerClientId:share.clientId,payerName:share.clientId?null:names[i],method:payment.method,amount:payment.amount,tenderedAmount:payment.tenderedAmount,changeAmount:payment.changeAmount,operationKey:'sale_'+randomUUID(),
        }});
        await tx.paymentAllocation.create({data:{arenaId:actor.arenaId,paymentId:saved.id,chargeId:charge.id,amount:payment.amount}});
        await auditFinancialOperation(tx,actor,'CREATE','Payment',saved.id);
      }
    }
    for(const [productId,group] of stock) {
      const movement=await tx.stockMovement.create({data:{
        arenaId:actor.arenaId,productId,actorId:actor.userId,kind:'SALE',saleOrderId:id,quantity:decimalMilli(-group.quantity),reason:description,
        operationKey:'sale_'+randomUUID(),requestHash:hash({orderId:id,productId,quantity:String(group.quantity)}),
      }});
      await auditFinancialOperation(tx,actor,'CREATE','StockMovement',movement.id,description);
    }
    await finish(tx,actor,id,data,fingerprint,'CLOSED',{...price,...rentalFields});
    if(data.discount) await auditFinancialOperation(tx,actor,'DISCOUNT','SalesOrder',id,'Desconto R$ '+price.discountAmount+' · '+price.discountReason);
    const saved=await detail(tx,actor,id);
    return {...saved,negativeStock:[...stock].filter(([,group])=>group.next<0n).map(([productId,group])=>({productId,name:group.name,stockQuantity:decimalMilli(group.next)}))};
  });
}

function ensureCorrectable(order) {
  if(order.status!=='CLOSED'||order.correction) fail(409,'Venda não está disponível para correção');
}
async function refundPlan(tx,actor,order,ctx) {
  const chargeIds=order.shares.map(s=>s.origin.charges[0]?.id);
  if(chargeIds.some(id=>!id)) fail(409,'Cobranças da venda inconsistentes');
  const allocations=await tx.paymentAllocation.findMany({
    where:{arenaId:actor.arenaId,chargeId:{in:chargeIds}},
    include:{payment:{select:{id:true,method:true}},reversals:{select:{amount:true}}},
    orderBy:[{paymentId:'asc'},{chargeId:'asc'}],
  });
  const consumption = planSaleRefunds(
    order.id,order.total.toFixed(2),allocations
  );

  const rentalRefund = await planRentalRefund(
    tx,actor,ctx,order,fail
  );

  const rentalRefundedAmount = rentalRefund?.amount ?? '0.00';

  const methods = new Map(
    consumption.refunds.map(r=>[r.method,moneyToCents(r.amount)])
  );

  if(rentalRefund) {
    methods.set(
      rentalRefund.method,
      (methods.get(rentalRefund.method)??0n) +
      moneyToCents(rentalRefund.amount)
    );
  }

  return {
    ...consumption,
    chargeIds,
    rentalRefund,
    rentalRefundedAmount,
    consumptionRefundedAmount:consumption.refundedAmount,
    refundedAmount:centsToMoney(
      moneyToCents(consumption.refundedAmount) +
      moneyToCents(rentalRefundedAmount)
    ),
    refunds:[...methods].map(([method,amount])=>({
      method,amount:centsToMoney(amount),
    })),
    hasRefund:Boolean(consumption.payments.length || rentalRefund),
    refundHash:order.reservationId
      ? hash({consumption:consumption.refundHash,rental:rentalRefund})
      : consumption.refundHash,
  };
}
async function tableAvailable(tx,actor,order) {
  if(!order.tableId) return false;
  const table=await tx.diningTable.findUnique({where:scoped(actor,order.tableId)});
  return Boolean(table?.active)&&!(await tx.salesOrder.count({where:{arenaId:actor.arenaId,tableId:order.tableId,status:'OPEN'}}));
}
async function correctionSession(tx,actor) {
  return tx.cashSession.findFirst({where:{arenaId:actor.arenaId,operatorId:actor.userId,closedAt:null},select:{id:true,cashRegister:{select:{name:true}}}});
}
export async function getCorrectionPreview(db,actor,id) {
  id=v.saleId(id);
  return write(db,actor,'sales.reverse',async(tx,ctx)=>{
    const order=await row(tx,actor,id);
    ensureCorrectable(order);
    const plan=await refundPlan(tx,actor,order,ctx);
    const session=await correctionSession(tx,actor);
    return {refundHash:plan.refundHash,refundedAmount:plan.refundedAmount,refunds:plan.refunds,canceledDebt:plan.canceledDebt,
      rentalRefundedAmount:plan.rentalRefundedAmount,
      consumptionRefundedAmount:plan.consumptionRefundedAmount,
      reservationId:order.reservationId,
      session,tableAvailable:await tableAvailable(tx,actor,order),expectedVersion:order.version};
  });
}
export async function correctOrder(db,actor,id,input) {
  id=v.saleId(id);
  const data=v.parseSaleCorrection(input);
  const fingerprint=hash({id,actorId:actor.userId,...data});
  return write(db,actor,'sales.reverse',async(tx,ctx)=>{
    if(data.kind==='REOPEN'&&!['sales.reopen','sales.open','sales.edit'].every(p=>ctx.permissions.includes(p))) fail(403,'Acesso negado');
    const previous=await tx.salesCorrection.findUnique({where:{arenaId_operationKey:{arenaId:actor.arenaId,operationKey:data.operationKey}}});
    if(previous) {
      if(previous.orderId!==id||previous.requestHash!==fingerprint) fail(409,'Chave de operação já utilizada');
      return detail(tx,actor,previous.replacementOrderId??id);
    }
    await subscription(tx,actor);
    const order=await row(tx,actor,id);
    ensureCorrectable(order);
    if(order.version!==data.expectedVersion) fail(409,'Comanda alterada. Atualize os dados');
    const plan=await refundPlan(tx,actor,order,ctx);
    if(plan.refundHash!==data.expectedRefundHash) fail(409,'Recebimentos alterados. Atualize os valores de estorno');
    const session=plan.hasRefund?await correctionSession(tx,actor):null;
    if(plan.hasRefund&&(!session||session.id!==data.sessionId)) fail(409,'Abra seu caixa e atualize os valores de estorno');
    if(!plan.hasRefund&&data.sessionId) fail(409,'Caixa desnecessário para esta correção');
    if(data.keepTable&&!(await tableAvailable(tx,actor,order))) fail(409,'Mesa indisponível. Escolha reabrir sem mesa');
    // Confere todo o estoque e saldo em dinheiro ANTES de criar a correção.
    for(const movement of order.movements) {
      const balance=await tx.stockMovement.aggregate({where:{arenaId:actor.arenaId,productId:movement.productId},_sum:{quantity:true}});
      if(quantityMilli(balance._sum.quantity?.toString()??'0')-quantityMilli(movement.quantity.toString())>999999999999999999n) fail(409,'Limite de estoque excedido');
    }
    const cash=plan.refunds.find(r=>r.method==='CASH');
    if(cash) {
      const [balance]=await tx.$queryRaw`
        SELECT (s."openingAmount"+COALESCE((SELECT SUM(CASE WHEN m."type" IN ('RECEIPT','SUPPLY','REVERSAL_IN') THEN m."amount" ELSE -m."amount" END)
        FROM "CashMovement" m WHERE m."arenaId"=s."arenaId" AND m."sessionId"=s."id" AND m."method"='CASH'),0)>=${cash.amount}::numeric) AS sufficient
        FROM "CashSession" s WHERE s."arenaId"=${actor.arenaId}::uuid AND s."id"=${session.id}::uuid
      `;
      if(balance?.sufficient!==true) fail(409,'Saldo em dinheiro insuficiente para estorno');
    }
    let replacementId=null;
    if(data.kind==='REOPEN') {
      const last=await tx.salesOrder.aggregate({where:{arenaId:actor.arenaId},_max:{number:true}});
      const number=(last._max.number??0)+1;
      if(number>=2147483647) fail(409,'Limite de numeração excedido');
      const replacement=await tx.salesOrder.create({data:{arenaId:actor.arenaId,number,kind:order.kind,name:order.name,note:order.note,openingClientId:order.openingClientId,openingName:order.openingName,reservationId:order.reservationId,
        tableId:data.keepTable?order.tableId:null,createdById:actor.userId,total:centsToMoney(moneyToCents(order.total.toString())+moneyToCents(order.discountAmount.toString())),operationKey:'reopen_'+randomUUID(),requestHash:fingerprint}});
      replacementId=replacement.id;
      if(order.items.length) await tx.salesOrderItem.createMany({data:order.items.map(item=>({
        arenaId:actor.arenaId,orderId:replacementId,productId:item.productId,productName:item.productName,unit:item.unit,
        itemKind:item.itemKind,
        dayUseDate:item.dayUseDate,
        dayUseStartMinute:item.dayUseStartMinute,
        dayUseEndMinute:item.dayUseEndMinute,
        unitPrice:item.unitPrice,quantity:item.quantity,amount:item.amount,operationKey:'reopen_'+randomUUID(),requestHash:hash({source:item.id,replacementId}),
      }))});
      await auditFinancialOperation(tx,actor,'CREATE','SalesOrder',replacementId,'Reabertura da venda #'+order.number);
    }
    const rentalCorrectionFields = await executeRentalRefund(
      tx,actor,order,plan.rentalRefund,session,data.reason
    );

    const correction=await tx.salesCorrection.create({data:{arenaId:actor.arenaId,orderId:id,replacementOrderId:replacementId,actorId:actor.userId,
      kind:data.kind,reason:data.reason,
      refundedAmount:plan.consumptionRefundedAmount,
      ...rentalCorrectionFields,operationKey:data.operationKey,requestHash:fingerprint,createdAt:new Date()}});
    for(const payment of plan.payments) {
      await reversePaymentInTransaction(tx,actor,payment.paymentId,parsePaymentReversal({sessionId:session.id,reason:data.reason,
        operationKey:'sale_correction_'+randomUUID(),allocations:payment.allocations}),correction.id);
    }
    for(const chargeId of plan.chargeIds) {
      await tx.charge.update({where:scoped(actor,chargeId),data:{status:'CANCELED',canceledAt:new Date(),canceledById:actor.userId,
        cancelReason:data.reason,cancelKey:'sale_correction_'+randomUUID(),version:{increment:1}}});
      await auditFinancialOperation(tx,actor,'CANCEL','Charge',chargeId,data.reason);
    }
    for(const movement of order.movements) {
      const restored=await tx.stockMovement.create({data:{arenaId:actor.arenaId,productId:movement.productId,actorId:actor.userId,
        kind:'SALE_REVERSAL',saleCorrectionId:correction.id,quantity:decimalMilli(-quantityMilli(movement.quantity.toString())),reason:data.reason,
        operationKey:'sale_correction_'+randomUUID(),requestHash:hash({correctionId:correction.id,productId:movement.productId})}});
      await auditFinancialOperation(tx,actor,'CREATE','StockMovement',restored.id,data.reason);
    }
    await auditFinancialOperation(tx,actor,data.kind==='REOPEN'?'REOPEN':'REVERSE','SalesOrder',id,data.reason);
    await auditFinancialOperation(tx,actor,'CREATE','SalesCorrection',correction.id,data.reason);
    return detail(tx,actor,replacementId??id);
  },{timeout:60000});
}

export async function transferItem(db,actor,id,input) {
  id=v.saleId(id);
  const data=v.parseSaleTransfer(input);
  if(id===data.destinationOrderId) fail(409,'Escolha outra comanda');
  const fingerprint=hash({id,actorId:actor.userId,...data});
  return write(db,actor,'sales.transfer',async tx=>{
    const previous=await tx.salesItemTransfer.findUnique({where:{arenaId_operationKey:{arenaId:actor.arenaId,operationKey:data.operationKey}}});
    if(previous){
      if(previous.requestHash!==fingerprint||previous.sourceOrderId!==id) fail(409,'Chave de operação já utilizada');
      return detail(tx,actor,id);
    }
    await subscription(tx,actor);
    const source=await row(tx,actor,id);
    const destination=await row(tx,actor,data.destinationOrderId);
    ensureOpen(source,data.expectedVersion);
    ensureOpen(destination,data.expectedDestinationVersion);
    const item=source.items.find(i=>i.id===data.itemId);
    if(!item) fail(404,'Item não encontrado');
    if(await tx.salesOrderItem.count({where:{arenaId:actor.arenaId,orderId:destination.id}})>=200) fail(409,'Limite de itens da comanda de destino atingido');
    if (
      item.itemKind === 'DAY_USE' &&
      quantityMilli(data.quantity) % 1000n !== 0n
    ) {
      fail(400, 'Informe uma quantidade inteira de participantes');
    }

    let split,sourceTotal,destinationTotal;
    try {
      split=v.calculateTransferAmounts(item.unitPrice.toFixed(2),item.quantity.toFixed(3),data.quantity);
      sourceTotal=centsToMoney(moneyToCents(source.total.toString())-moneyToCents(split.sourceAmountBefore)+moneyToCents(split.sourceAmountAfter));
      destinationTotal=centsToMoney(moneyToCents(destination.total.toString())+moneyToCents(split.destinationAmount));
    } catch(error){fail(409,error.message);}
    if(split.sourceAmountBefore!==item.amount.toFixed(2)) fail(409,'Valor do item inconsistente');
    const full=quantityMilli(split.remaining)===0n;
    await tx.salesOrderItem.update({where:scoped(actor,item.id),data:full?{active:false}:{quantity:split.remaining,amount:split.sourceAmountAfter}});
    const moved=await tx.salesOrderItem.create({data:{arenaId:actor.arenaId,orderId:destination.id,productId:item.productId,productName:item.productName,unit:item.unit,
        itemKind:item.itemKind,
        dayUseDate:item.dayUseDate,
        dayUseStartMinute:item.dayUseStartMinute,
        dayUseEndMinute:item.dayUseEndMinute,unitPrice:item.unitPrice,quantity:data.quantity,amount:split.destinationAmount,operationKey:'transfer_'+randomUUID(),requestHash:fingerprint}});
    await setOrderTotal(tx,actor,id,sourceTotal);
    await setOrderTotal(tx,actor,destination.id,destinationTotal);
    const transfer=await tx.salesItemTransfer.create({data:{arenaId:actor.arenaId,sourceOrderId:id,destinationOrderId:destination.id,sourceItemId:item.id,destinationItemId:moved.id,actorId:actor.userId,quantity:data.quantity,sourceQuantityBefore:item.quantity,sourceAmountBefore:split.sourceAmountBefore,sourceAmountAfter:split.sourceAmountAfter,destinationAmount:split.destinationAmount,operationKey:data.operationKey,requestHash:fingerprint}});
    await auditFinancialOperation(tx,actor,'TRANSFER','SalesItemTransfer',transfer.id,'#'+source.number+' → #'+destination.number+' · '+data.quantity+' '+item.unit+' '+item.productName);
    return detail(tx,actor,id);
  });
}
