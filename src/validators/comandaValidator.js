import { parseChargeDate } from './cobrancaValidator.js';
import { parseMoney, moneyToCents, centsToMoney, CASH_PAYMENT_METHODS } from './caixaValidator.js';
import { parseQuantity, quantityMilli, decimalMilli } from './produtoValidator.js';
import { isValidId } from './commonValidator.js';
import { parsePage } from '../utils/pagination.js';

function object(input, fields) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !fields.includes(key))) throw new Error('Dados inválidos');
}
function text(value, max, optional = false) {
  if (optional && value == null) return null;
  if (typeof value !== 'string' || value.includes('\0') || value.trim().length > max || (!optional && !value.trim())) throw new Error('Texto inválido');
  return value.trim() || null;
}
export function saleId(value) {
  if (!isValidId(value)) throw new Error('Identificador inválido');
  return value.toLowerCase();
}
function optionalId(value) { return value == null ? null : saleId(value); }
function key(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{8,120}$/.test(value)) throw new Error('Chave de operação inválida');
  return value;
}
function version(value) {
  if (!Number.isSafeInteger(value) || value < 1 || value >= 2147483647) throw new Error('Versão inválida');
  return value;
}
function boolean(value) { if (typeof value !== 'boolean') throw new Error('Situação inválida'); return value; }
export function parseTableCreate(input) {
  object(input, ['name']);
  return { name: text(input.name, 80) };
}
export function parseTableUpdate(input) {
  object(input, ['name','active','expectedUpdatedAt']);
  if (typeof input.expectedUpdatedAt !== 'string') throw new Error('Versão inválida');
  const date = new Date(input.expectedUpdatedAt);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== input.expectedUpdatedAt) throw new Error('Versão inválida');
  return { name: text(input.name, 80), active: boolean(input.active), expectedUpdatedAt: input.expectedUpdatedAt };
}
export function parseSaleOpen(input) {
  object(input, [
    'kind','name','note','tableId','clientId',
    'operationKey','reservationId','expectedReservationVersion'
  ]);

  if (!['TAB','DIRECT'].includes(input.kind))
    throw new Error('Tipo de comanda inválido');

  const tableId = optionalId(input.tableId);
  const clientId = optionalId(input.clientId);
  const reservationId = optionalId(input.reservationId);
  const name = text(input.name,120,true);

  if (input.kind === 'DIRECT' && (tableId || reservationId))
    throw new Error('Venda direta não possui mesa ou reserva');

  if (clientId && name)
    throw new Error('Escolha um cliente cadastrado ou informe um nome avulso');

  if (reservationId && (clientId || name))
    throw new Error('A identificação será obtida da reserva');

  if (!reservationId && input.expectedReservationVersion != null)
    throw new Error('Informe a reserva');

  return {
    kind: input.kind,
    name,
    note: text(input.note,500,true),
    tableId,
    operationKey: key(input.operationKey),
    ...(clientId ? {clientId} : {}),
    ...(reservationId ? {
      reservationId,
      expectedReservationVersion: version(input.expectedReservationVersion),
    } : {}),
  };
}
export function parseSaleAddItem(input) {
  object(input, ['productId','quantity','expectedVersion','operationKey']);
  return { productId: saleId(input.productId), quantity: parseQuantity(input.quantity), expectedVersion: version(input.expectedVersion), operationKey: key(input.operationKey) };
}
export function parseSaleItemUpdate(input) {
  object(input, ['quantity','expectedVersion']);
  return { quantity: parseQuantity(input.quantity, { allowZero: true }), expectedVersion: version(input.expectedVersion) };
}
export function parseSaleFinish(input) {
  object(input, ['expectedVersion','operationKey']);
  return { expectedVersion: version(input.expectedVersion), operationKey: key(input.operationKey) };
}
// Preço em centavos x milésimos de unidade, arredondamento comercial por item.
export function calculateItemAmount(unitPrice, quantity) {
  const price = moneyToCents(unitPrice);
  const milli = quantityMilli(quantity);
  if (price < 0n || milli <= 0n) throw new Error('Preço ou quantidade inválidos');
  return centsToMoney((price * milli + 500n) / 1000n);
}

export function parseRentalCheckout(input) {
  object(input, ['fingerprint','clientId','payment','fiado']);

  if (typeof input.fingerprint !== 'string' ||
      !/^[a-f0-9]{64}$/.test(input.fingerprint)) {
    throw new Error('Atualize o saldo da reserva');
  }

  if (input.fiado !== undefined && typeof input.fiado !== 'boolean') {
    throw new Error('Confirmação de fiado inválida');
  }

  let payment = null;

  if (input.payment != null) {
    const p = input.payment;
    object(p, ['method','amount','tenderedAmount']);

    if (!CASH_PAYMENT_METHODS.includes(p.method)) {
      throw new Error('Forma de pagamento inválida');
    }

    const amount = parseMoney(p.amount, {allowZero:false});
    const tenderedAmount = parseMoney(
      p.tenderedAmount ?? amount,
      {allowZero:false}
    );

    const change = moneyToCents(tenderedAmount) - moneyToCents(amount);

    if (change < 0n || (p.method !== 'CASH' && change !== 0n)) {
      throw new Error('Troco inválido');
    }

    payment = {
      method: p.method,
      amount,
      tenderedAmount,
      changeAmount: centsToMoney(change),
    };
  }

  return {
    fingerprint: input.fingerprint,
    clientId: optionalId(input.clientId),
    payment,
    fiado: input.fiado === true,
  };
}

export function parseSaleClose(input) {

  object(input, ['expectedVersion','operationKey','shares','discount','rental']);
  const rental = input.rental === undefined
    ? undefined
    : parseRentalCheckout(input.rental);

  const discount=input.discount===undefined?undefined:parseSaleDiscount(input.discount);
  if (!Array.isArray(input.shares) || input.shares.length > 30) throw new Error('Rateio inválido (máximo 30 participantes)');
  const clients = new Set();
  const shares = input.shares.map(share => {
    object(share, ['clientId','name','amount','payments','fiado']);
    const clientId = optionalId(share.clientId);
    if (clientId && clients.has(clientId)) throw new Error('Informe uma única participação por cliente');
    if (clientId) clients.add(clientId);
    const amount = parseMoney(share.amount, { allowZero: false });
    if (!Array.isArray(share.payments) || share.payments.length > 8) throw new Error('Pagamentos inválidos (máximo 8 por participante)');
    const payments = share.payments.map(payment => {
      object(payment, ['method','amount','tenderedAmount']);
      if (!CASH_PAYMENT_METHODS.includes(payment.method)) throw new Error('Forma de pagamento inválida');
      const amount = parseMoney(payment.amount, { allowZero: false });
      const tenderedAmount = parseMoney(payment.tenderedAmount ?? amount, { allowZero: false });
      const change = moneyToCents(tenderedAmount) - moneyToCents(amount);
      if (change < 0n || (payment.method !== 'CASH' && change !== 0n)) throw new Error('Troco inválido');
      return { method: payment.method, amount, tenderedAmount, changeAmount: centsToMoney(change) };
    });
    const paid = payments.reduce((sum,payment) => sum + moneyToCents(payment.amount),0n);
    const outstanding = moneyToCents(amount) - paid;
    if (outstanding < 0n) throw new Error('Pagamento excede valor do participante');
    if (outstanding > 0n && !clientId) throw new Error('Fiado exige cliente cadastrado');
    if (share.fiado !== undefined && typeof share.fiado !== 'boolean') throw new Error('Confirmação de fiado inválida');
    if (outstanding > 0n && share.fiado !== true) throw new Error('Confirme o lançamento do saldo no fiado');
    return {
      clientId, name: text(share.name, 200, true), amount,
      payments, paidAtClose: centsToMoney(paid), outstanding: centsToMoney(outstanding),
    };
  });
  // Também valida limite decimal da soma de todas as participações.
  centsToMoney(shares.reduce((sum, share) => sum + moneyToCents(share.amount),0n));
  return { expectedVersion: version(input.expectedVersion), operationKey: key(input.operationKey), shares, ...(discount?{discount}:{}), ...(rental?{rental}:{}) };
}
export function parseOrderQuery(input = {}) {
  object(input, ['page','status','kind','search']);
  if (Object.values(input).some(value => typeof value !== 'string')) throw new Error('Consulta inválida');
  const page = parsePage(input.page);
  const status = input.status ?? 'OPEN';
  const kind = input.kind ?? 'ALL';
  if (!page || !['ALL','OPEN','CLOSED','CANCELED','CORRECTED'].includes(status) || !['ALL','TAB','DIRECT'].includes(kind)) throw new Error('Filtro inválido');
  return { page, status, kind, search: text(input.search,120,true) };
}
export function parseSalesSearch(input = {}) {
  object(input, ['page','search']);
  if (Object.values(input).some(value => typeof value !== 'string')) throw new Error('Consulta inválida');
  const page = parsePage(input.page);
  if (!page) throw new Error('Página inválida');
  return { page, search: text(input.search,120,true) };
}

export function parseSaleCorrection(input) {
  object(input, ['kind','reason','operationKey','expectedVersion','expectedRefundHash','keepTable','sessionId']);
  if (!['REVERSE','REOPEN'].includes(input.kind)) throw new Error('Correção inválida');
  if (typeof input.expectedRefundHash !== 'string' || !/^[a-f0-9]{64}$/.test(input.expectedRefundHash)) throw new Error('Atualize os valores de estorno');
  if (typeof input.keepTable !== 'boolean' || (input.kind === 'REVERSE' && input.keepTable)) throw new Error('Seleção de mesa inválida');
  return {kind:input.kind,reason:text(input.reason,500,true)??(input.kind==='REOPEN'?'Reabertura de comanda — motivo não informado (automático)':'Estorno de venda — motivo não informado (automático)'),operationKey:key(input.operationKey),expectedVersion:version(input.expectedVersion),expectedRefundHash:input.expectedRefundHash,keepTable:input.keepTable,sessionId:optionalId(input.sessionId)};
}

export function parseSaleDiscount(input) {
  object(input,['kind','value','reason']);
  if (!['FIXED','PERCENT'].includes(input.kind)) throw new Error('Tipo de desconto inválido');
  const value=parseMoney(input.value,{allowZero:false});
  if(input.kind==='PERCENT'&&moneyToCents(value)>10000n) throw new Error('Percentual máximo de 100%');
  return {kind:input.kind,value,reason:text(input.reason,500,true)??'Desconto — motivo não informado (automático)'};
}
export function calculateSaleDiscount(gross, discount) {
  const total=moneyToCents(gross);
  if(!discount) return {total:centsToMoney(total),discountAmount:'0.00',discountRate:null,discountReason:null};
  const d=parseSaleDiscount(discount);
  const value=moneyToCents(d.value);
  const amount=d.kind==='PERCENT'?(total*value+5000n)/10000n:value;
  if(amount<=0n||amount>total) throw new Error('Desconto deve ser positivo e não exceder o total');
  return {total:centsToMoney(total-amount),discountAmount:centsToMoney(amount),discountRate:d.kind==='PERCENT'?d.value:null,discountReason:d.reason};
}
export function parseSaleTransfer(input) {
  object(input,['itemId','destinationOrderId','quantity','expectedVersion','expectedDestinationVersion','operationKey']);
  return {itemId:saleId(input.itemId),destinationOrderId:saleId(input.destinationOrderId),quantity:parseQuantity(input.quantity),expectedVersion:version(input.expectedVersion),expectedDestinationVersion:version(input.expectedDestinationVersion),operationKey:key(input.operationKey)};
}
export function calculateTransferAmounts(price,before,quantity) {
  const original=quantityMilli(parseQuantity(before));
  const moved=quantityMilli(parseQuantity(quantity));
  if(moved>original) throw new Error('Quantidade superior à disponível no item');
  const remaining=original-moved;
  return {remaining:decimalMilli(remaining),sourceAmountBefore:calculateItemAmount(price,before),sourceAmountAfter:remaining?calculateItemAmount(price,decimalMilli(remaining)):'0.00',destinationAmount:calculateItemAmount(price,quantity)};
}


export function parseDayUseSettings(input) {
  object(input, ['price', 'expectedVersion']);

  return {
    price: input.price === null
      ? null
      : parseMoney(input.price, { allowZero: false }),

    expectedVersion: version(input.expectedVersion),
  };
}

export function parseDayUseAdd(input) {
  object(input, [
    'quantity',
    'date',
    'startMinute',
    'endMinute',
    'unitPriceOverride',
    'expectedVersion',
    'expectedSettingsVersion',
    'operationKey',
  ]);

  const quantity = parseQuantity(input.quantity);

  if (quantityMilli(quantity) % 1000n !== 0n) {
    throw new Error('Informe uma quantidade inteira de participantes');
  }

  const startMinute = input.startMinute ?? null;
  const endMinute = input.endMinute ?? null;

  if (startMinute !== null || endMinute !== null) {
    if (
      !Number.isInteger(startMinute) ||
      !Number.isInteger(endMinute) ||
      startMinute < 0 ||
      startMinute > 1439 ||
      endMinute > 1440 ||
      endMinute <= startMinute
    ) {
      throw new Error('Horário de Day Use inválido');
    }
  }

  return {
    quantity,
    date: parseChargeDate(input.date),
    startMinute,
    endMinute,

    unitPriceOverride: input.unitPriceOverride == null
      ? null
      : parseMoney(input.unitPriceOverride, { allowZero: false }),

    expectedVersion: version(input.expectedVersion),
    expectedSettingsVersion: version(input.expectedSettingsVersion),
    operationKey: key(input.operationKey),
  };
}
