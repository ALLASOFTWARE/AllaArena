import * as v from '../validators/comandaValidator.js';
import * as service from '../services/comandaService.js';
import { StockError } from '../services/produtoService.js';

function validate(input, parser) {
  try { parser(input); return input; }
  catch (error) { throw new service.SaleError(400,error.message); }
}
function id(value) {
  try { return v.saleId(value); }
  catch { throw new service.SaleError(404,'Registro não encontrado'); }
}
export function createComandaController({ database }) {
  function handle(action,key=null,status=200) {
    return async(req,res)=>{
      try {
        const data=await action(req);
        return res.status(status).json(key?{[key]:data}:data);
      } catch(error) {
        if(error instanceof service.SaleError||error instanceof StockError) return res.status(error.status).json({error:error.message});
        if(error.message==='Acesso negado') return res.status(403).json({error:error.message});
        if(error.message==='Cliente não encontrado') return res.status(404).json({error:error.message});
        if(['Assinatura vigente necessária','Cliente inativo','Limite de fiado excedido','Valor monetário inválido','Valor monetário excede o limite'].includes(error.message)) return res.status(409).json({error:error.message});
        if(error.code==='P2002') return res.status(409).json({error:'Registro ou operação já existente'});
        throw error;
      }
    };
  }
  return {
    tables:handle(req=>service.listTables(database,req.actor,validate(req.query,v.parseSalesSearch))),
    createTable:handle(req=>service.createTable(database,req.actor,validate(req.body,v.parseTableCreate)),'table',201),
    updateTable:handle(req=>service.updateTable(database,req.actor,id(req.params.id),validate(req.body,v.parseTableUpdate)),'table'),
    list:handle(req=>service.listOrders(database,req.actor,validate(req.query,v.parseOrderQuery))),
    get:handle(req=>service.getOrder(database,req.actor,id(req.params.id)),'order'),
    products:handle(req=>service.listSaleProducts(database,req.actor,validate(req.query,v.parseSalesSearch))),
    clients:handle(req=>service.listSaleClients(database,req.actor,validate(req.query,v.parseSalesSearch))),
    cash:handle(req=>service.getOwnCashSession(database,req.actor),'session'),
    open:handle(req=>service.openOrder(database,req.actor,validate(req.body,v.parseSaleOpen)),'order',201),
    dayUseSettings:handle(
      req=>service.getDayUseSettings(database,req.actor),
      'settings'
    ),

    updateDayUseSettings:handle(
      req=>service.updateDayUseSettings(
        database,req.actor,
        validate(req.body,v.parseDayUseSettings)
      ),
      'settings'
    ),

    addDayUse:handle(
      req=>service.addDayUseItem(
        database,req.actor,id(req.params.id),
        validate(req.body,v.parseDayUseAdd)
      ),
      'order',201
    ),

    addItem:handle(req=>service.addItem(database,req.actor,id(req.params.id),validate(req.body,v.parseSaleAddItem)),'order',201),
    updateItem:handle(req=>service.updateItem(database,req.actor,id(req.params.id),id(req.params.itemId),validate(req.body,v.parseSaleItemUpdate)),'order'),
    transfer:handle(req=>service.transferItem(database,req.actor,id(req.params.id),validate(req.body,v.parseSaleTransfer)),'order'),
    close:handle(req=>service.closeOrder(database,req.actor,id(req.params.id),validate(req.body,v.parseSaleClose)),'order'),
    correctionPreview:handle(req=>service.getCorrectionPreview(database,req.actor,id(req.params.id)),'preview'),
    correct:handle(req=>service.correctOrder(database,req.actor,id(req.params.id),validate(req.body,v.parseSaleCorrection)),'order'),
    cancel:handle(req=>service.cancelOrder(database,req.actor,id(req.params.id),validate(req.body,v.parseSaleFinish)),'order'),
  };
}
