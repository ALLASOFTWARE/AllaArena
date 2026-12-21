import { isValidId } from './commonValidator.js';
import { parsePage } from '../utils/pagination.js';

function object(input, fields) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => !fields.includes(key))) {
    throw new Error('Dados inválidos');
  }
}
function text(value, max, optional = false) {
  if (optional && value == null) return null;
  if (typeof value !== 'string' || value.includes('\0') || value.trim().length > max) {
    throw new Error('Texto inválido');
  }
  const result = value.trim();
  if (!result && !optional) throw new Error('Texto obrigatório');
  return result || null;
}
function boolean(value) {
  if (typeof value !== 'boolean') throw new Error('Situação inválida');
  return value;
}
export function parseProductId(value) {
  if (!isValidId(value)) throw new Error('Identificador inválido');
  return value.toLowerCase();
}
export function parseQuantity(value, { allowZero = false } = {}) {
  if (typeof value !== 'string' || !/^\d{1,15}(\.\d{1,3})?$/.test(value)) {
    throw new Error('Quantidade inválida');
  }
  const [whole, fraction = ''] = value.split('.');
  const milli = BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0'));
  if (!allowZero && milli === 0n) throw new Error('Quantidade deve ser positiva');
  return decimalMilli(milli);
}
export function decimalMilli(milli) {
  const abs = milli < 0n ? -milli : milli;
  return (milli < 0n ? '-' : '') + String(abs / 1000n) + '.' + String(abs % 1000n).padStart(3, '0');
}
export function quantityMilli(value) {
  const s = String(value);
  if (!/^-?\d+(\.\d{1,3})?$/.test(s)) throw new Error('Saldo de estoque inválido');
  const [whole, fraction = ''] = s.replace(/^-/, '').split('.');
  const n = BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0'));
  return s.startsWith('-') ? -n : n;
}
function price(value) {
  if (typeof value !== 'string' || !/^\d{1,16}(\.\d{1,2})?$/.test(value)) {
    throw new Error('Preço inválido');
  }
  const [whole, fraction = ''] = value.split('.');
  return String(BigInt(whole)) + '.' + fraction.padEnd(2, '0');
}
function key(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{8,120}$/.test(value)) {
    throw new Error('Chave de operação inválida');
  }
  return value;
}
function version(value) {
  if (typeof value !== 'string') throw new Error('Versão inválida');
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) throw new Error('Versão inválida');
  return value;
}
const productFields = ['name', 'categoryId', 'description', 'unit', 'salePrice', 'minimumStock'];
function fields(input) {
  return {
    name: text(input.name, 150),
    categoryId: parseProductId(input.categoryId),
    description: text(input.description, 500, true),
    unit: text(input.unit, 20),
    salePrice: price(input.salePrice),
    minimumStock: parseQuantity(input.minimumStock, { allowZero: true }),
  };
}
export function parseProductCreate(input) {
  object(input, [...productFields, 'initialStock', 'operationKey']);
  return {
    ...fields(input),
    initialStock: parseQuantity(input.initialStock ?? '0', { allowZero: true }),
    operationKey: key(input.operationKey),
  };
}
export function parseProductUpdate(input) {
  object(input, [...productFields, 'active', 'expectedUpdatedAt']);
  return { ...fields(input), active: boolean(input.active), expectedUpdatedAt: version(input.expectedUpdatedAt) };
}
export function parseCategoryCreate(input) {
  object(input, ['name']);
  return { name: text(input.name, 120) };
}
export function parseCategoryUpdate(input) {
  object(input, ['name', 'active', 'expectedUpdatedAt']);
  return { name: text(input.name, 120), active: boolean(input.active), expectedUpdatedAt: version(input.expectedUpdatedAt) };
}
export function parseStockMovement(input) {
  object(input, ['kind', 'quantity', 'reason', 'operationKey']);
  if (!['ENTRY', 'EXIT', 'ADJUSTMENT'].includes(input.kind)) throw new Error('Movimentação inválida');
  return {
    kind: input.kind,
    // No ajuste, quantity é o saldo físico contado, não o delta.
    quantity: parseQuantity(input.quantity, { allowZero: input.kind === 'ADJUSTMENT' }),
    reason: text(input.reason, 500, true),
    operationKey: key(input.operationKey),
  };
}
export function parseStockPolicy(input) {
  object(input, ['allowNegativeStock']);
  return { allowNegativeStock: boolean(input.allowNegativeStock) };
}
function query(input, extras = []) {
  object(input, ['page', 'search', 'status', ...extras]);
  if (Object.values(input).some(v => typeof v !== 'string')) throw new Error('Consulta inválida');
  const page = parsePage(input.page);
  const status = input.status ?? 'ALL';
  if (page === null || !['ALL','ACTIVE','INACTIVE'].includes(status)) throw new Error('Consulta inválida');
  return { page, status, search: text(input.search ?? '', 150, true) ?? '' };
}
export function parseCategoryQuery(input = {}) {
  return query(input);
}
export function parseProductQuery(input = {}) {
  const base = query(input, ['categoryId', 'stock']);
  const stock = input.stock ?? 'ALL';
  if (!['ALL','LOW','NEGATIVE'].includes(stock)) throw new Error('Filtro de estoque inválido');
  return { ...base, stock, categoryId: input.categoryId ? parseProductId(input.categoryId) : null };
}
export function parseMovementQuery(input = {}) {
  object(input, ['page', 'productId']);
  if (Object.values(input).some(v => typeof v !== 'string')) throw new Error('Consulta inválida');
  const page = parsePage(input.page);
  if (page === null) throw new Error('Consulta inválida');
  return { page, productId: input.productId ? parseProductId(input.productId) : null };
}
