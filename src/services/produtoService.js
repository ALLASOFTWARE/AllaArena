import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import * as v from '../validators/produtoValidator.js';
import { loadFinancialActor, withFinancialTransaction, auditFinancialOperation } from './financeiroAccessService.js';
import { requireOperationalSubscription } from './assinaturaService.js';
import { paginationOptions, paginatedResult, PAGE_SIZE } from '../utils/pagination.js';

export class StockError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new StockError(status, message); };
const scoped = (actor, id) => ({ arenaId_id: { arenaId: actor.arenaId, id } });
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const productSelect = {
  id: true, name: true, categoryId: true, description: true, unit: true,
  salePrice: true, minimumStock: true, active: true, createdAt: true, updatedAt: true,
  category: { select: { id: true, name: true, active: true } },
};
const movementSelect = {
  id: true, productId: true, kind: true, quantity: true, reason: true, createdAt: true,
  actor: { select: { id: true, name: true } },
  product: { select: { id: true, name: true, unit: true } },
};
function sameVersion(record, expected) {
  if (record.updatedAt.toISOString() !== expected) fail(409, 'Registro alterado. Atualize os dados');
}
async function write(db, actor, permission, fn) {
  return withFinancialTransaction(db, actor, [permission], async (tx, context) => {
    await requireOperationalSubscription(tx, actor.arenaId);
    return fn(tx, context);
  });
}
async function category(db, actor, id, active = false) {
  const row = await db.productCategory.findUnique({ where: scoped(actor, id) });
  if (!row) fail(404, 'Categoria não encontrada');
  if (active && !row.active) fail(409, 'Categoria inativa');
  return row;
}
async function product(db, actor, id) {
  const row = await db.product.findUnique({ where: scoped(actor, id), select: productSelect });
  if (!row) fail(404, 'Produto não encontrado');
  return row;
}
async function balance(db, actor, id) {
  const result = await db.stockMovement.aggregate({
    where: { arenaId: actor.arenaId, productId: id },
    _sum: { quantity: true },
  });
  return v.quantityMilli(result._sum.quantity?.toString() ?? '0');
}
function serialize(row, stock) {
  return {
    ...row,
    salePrice: row.salePrice.toFixed(2),
    minimumStock: row.minimumStock.toFixed(3),
    stockQuantity: v.decimalMilli(stock),
    lowStock: stock <= v.quantityMilli(row.minimumStock.toString()),
    negativeStock: stock < 0n,
  };
}
async function detail(db, actor, id) {
  const row = await product(db, actor, id);
  return serialize(row, await balance(db, actor, id));
}
function serializeMovement(row) {
  return { ...row, quantity: row.quantity.toFixed(3) };
}
async function checkMovement(db, actor, current, delta) {
  if (delta === 0n) fail(409, 'Estoque já corresponde à quantidade informada');
  const next = current + delta;
  const max = 999999999999999999n;
  if (delta > max || delta < -max || next > max || next < -max) fail(409, 'Limite de estoque excedido');
  const policy = await db.arena.findUniqueOrThrow({ where: { id: actor.arenaId }, select: { allowNegativeStock: true } });
  if (!policy.allowNegativeStock && delta < 0n && next < 0n) fail(409, 'Estoque insuficiente');
  return next;
}
export async function listCategories(db, actor, input = {}) {
  const q = v.parseCategoryQuery(input);
  await loadFinancialActor(db, actor, ['products.read']);
  const rows = await db.productCategory.findMany({
    where: { arenaId: actor.arenaId,
      ...(q.status === 'ALL' ? {} : { active: q.status === 'ACTIVE' }),
      ...(q.search ? { name: { contains: q.search, mode: 'insensitive' } } : {}),
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }], ...paginationOptions(q.page),
  });
  return paginatedResult(rows, q.page, 'categories');
}
export async function createCategory(db, actor, input) {
  const data = v.parseCategoryCreate(input);
  return write(db, actor, 'products.categories.manage', async tx => {
    const duplicate = await tx.productCategory.findFirst({ where: { arenaId: actor.arenaId, name: { equals: data.name, mode: 'insensitive' } } });
    if (duplicate) fail(409, 'Categoria já cadastrada');
    const record = await tx.productCategory.create({ data: { ...data, arenaId: actor.arenaId } });
    await auditFinancialOperation(tx, actor, 'CREATE', 'ProductCategory', record.id);
    return record;
  });
}
export async function updateCategory(db, actor, id, input) {
  id = v.parseProductId(id);
  const { expectedUpdatedAt, ...data } = v.parseCategoryUpdate(input);
  return write(db, actor, 'products.categories.manage', async tx => {
    const previous = await category(tx, actor, id);
    sameVersion(previous, expectedUpdatedAt);
    const duplicated = await tx.productCategory.findFirst({ where: { arenaId: actor.arenaId, id: { not: id }, name: { equals: data.name, mode: 'insensitive' } } });
    if (duplicated) fail(409, 'Categoria já cadastrada');
    const record = await tx.productCategory.update({ where: scoped(actor, id), data });
    await auditFinancialOperation(tx, actor, 'UPDATE', 'ProductCategory', id);
    return record;
  });
}
export async function listProducts(db, actor, input = {}) {
  const q = v.parseProductQuery(input);
  await loadFinancialActor(db, actor, ['products.read']);
  const filters = [Prisma.sql`p."arenaId" = ${actor.arenaId}::uuid`];
  if (q.status !== 'ALL') filters.push(Prisma.sql`p."active" = ${q.status === 'ACTIVE'}`);
  if (q.categoryId) filters.push(Prisma.sql`p."categoryId" = ${q.categoryId}::uuid`);
  if (q.search) filters.push(Prisma.sql`(strpos(lower(p."name"), lower(${q.search})) > 0 OR strpos(lower(c."name"), lower(${q.search})) > 0)`);
  const conditions = [Prisma.sql`true`];
  if (q.stock === 'LOW') conditions.push(Prisma.sql`"stockQuantity" <= "minimumStock"`);
  if (q.stock === 'NEGATIVE') conditions.push(Prisma.sql`"stockQuantity" < 0`);
  const rows = await db.$queryRaw(Prisma.sql`
    WITH items AS (
      SELECT p."id", p."name", p."categoryId", p."description", p."unit", p."salePrice",
        p."minimumStock", p."active", p."createdAt", p."updatedAt",
        jsonb_build_object('id', c."id", 'name', c."name", 'active', c."active") AS category,
        COALESCE(s.balance, 0) AS "stockQuantity"
      FROM "Product" p
      JOIN "ProductCategory" c ON c."arenaId" = p."arenaId" AND c."id" = p."categoryId"
      LEFT JOIN LATERAL (
        SELECT SUM(m."quantity") AS balance FROM "StockMovement" m
        WHERE m."arenaId" = p."arenaId" AND m."productId" = p."id"
      ) s ON true WHERE ${Prisma.join(filters, ' AND ')}
    )
    SELECT * FROM items WHERE ${Prisma.join(conditions, ' AND ')}
    ORDER BY name ASC, id ASC OFFSET ${(q.page - 1) * PAGE_SIZE} LIMIT ${PAGE_SIZE + 1}
  `);
  return paginatedResult(rows.map(({stockQuantity, ...row}) => serialize(row, v.quantityMilli(stockQuantity.toString()))), q.page, 'products');
}
export async function getProduct(db, actor, id) {
  await loadFinancialActor(db, actor, ['products.read']);
  return detail(db, actor, v.parseProductId(id));
}
export async function createProduct(db, actor, input) {
  const { operationKey, initialStock, ...data } = v.parseProductCreate(input);
  const fingerprint = hash({ ...data, initialStock, actorId: actor.userId });
  return write(db, actor, 'products.create', async (tx, context) => {
    const existing = await tx.product.findUnique({ where: { arenaId_operationKey: { arenaId: actor.arenaId, operationKey } } });
    if (existing) {
      if (existing.requestHash !== fingerprint) fail(409, 'Chave de operação já utilizada');
      return detail(tx, actor, existing.id);
    }
    const initial = v.quantityMilli(initialStock);
    if (initial > 0n && !context.permissions.includes('stock.adjust')) fail(403, 'Acesso negado');
    await category(tx, actor, data.categoryId, true);
    const record = await tx.product.create({
      data: { ...data, arenaId: actor.arenaId, createdById: actor.userId, operationKey, requestHash: fingerprint },
    });
    await auditFinancialOperation(tx, actor, 'CREATE', 'Product', record.id);
    if (initial > 0n) {
      const movement = await tx.stockMovement.create({
        data: { arenaId: actor.arenaId, productId: record.id, actorId: actor.userId, kind: 'INITIAL',
          quantity: initialStock, operationKey: 'initial_' + record.id, requestHash: fingerprint },
      });
      await auditFinancialOperation(tx, actor, 'CREATE', 'StockMovement', movement.id);
    }
    return detail(tx, actor, record.id);
  });
}
export async function updateProduct(db, actor, id, input) {
  id = v.parseProductId(id);
  const { expectedUpdatedAt, ...data } = v.parseProductUpdate(input);
  return write(db, actor, 'products.update', async tx => {
    const row = await product(tx, actor, id);
    sameVersion(row, expectedUpdatedAt);
    await category(tx, actor, data.categoryId, data.categoryId !== row.categoryId);
    if (row.unit !== data.unit && await tx.stockMovement.count({ where: { arenaId: actor.arenaId, productId: id } })) {
      fail(409, 'Unidade não pode ser alterada após movimentações');
    }
    await tx.product.update({ where: scoped(actor, id), data });
    await auditFinancialOperation(tx, actor, 'UPDATE', 'Product', id);
    return detail(tx, actor, id);
  });
}
export async function listMovements(db, actor, input = {}) {
  const q = v.parseMovementQuery(input);
  await loadFinancialActor(db, actor, ['stock.read']);
  if (q.productId) await product(db, actor, q.productId);
  const rows = await db.stockMovement.findMany({
    where: { arenaId: actor.arenaId, ...(q.productId ? { productId: q.productId } : {}) },
    select: movementSelect,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...paginationOptions(q.page),
  });
  return paginatedResult(rows.map(serializeMovement), q.page, 'movements');
}
export async function recordMovement(db, actor, id, input) {
  id = v.parseProductId(id);
  const { operationKey, ...data } = v.parseStockMovement(input);
  const fingerprint = hash({ ...data, productId: id, actorId: actor.userId });
  const storedKey = 'manual_' + hash(operationKey);
  return write(db, actor, 'stock.adjust', async tx => {
    const existing = await tx.stockMovement.findUnique({ where: { arenaId_operationKey: { arenaId: actor.arenaId, operationKey: storedKey } } });
    if (existing) {
      if (existing.requestHash !== fingerprint) fail(409, 'Chave de operação já utilizada');
      const row = await tx.stockMovement.findUniqueOrThrow({ where: { id: existing.id }, select: movementSelect });
      return { movement: serializeMovement(row), product: await detail(tx, actor, id) };
    }
    await product(tx, actor, id);
    const current = await balance(tx, actor, id);
    const amount = v.quantityMilli(data.quantity);
    const delta = data.kind === 'ENTRY' ? amount : data.kind === 'EXIT' ? -amount : amount - current;
    await checkMovement(tx, actor, current, delta);
    const row = await tx.stockMovement.create({
      data: {
        arenaId: actor.arenaId, productId: id, actorId: actor.userId,
        kind: data.kind, quantity: v.decimalMilli(delta), reason: data.reason,
        operationKey: storedKey, requestHash: fingerprint,
      }, select: movementSelect,
    });
    await auditFinancialOperation(tx, actor, 'CREATE', 'StockMovement', row.id, data.reason);
    return { movement: serializeMovement(row), product: await detail(tx, actor, id) };
  });
}
export async function getPolicy(db, actor) {
  await loadFinancialActor(db, actor, ['products.read']);
  return db.arena.findUniqueOrThrow({ where: { id: actor.arenaId }, select: { allowNegativeStock: true } });
}
export async function setPolicy(db, actor, input) {
  const data = v.parseStockPolicy(input);
  return write(db, actor, 'stock.policy.manage', async tx => {
    const policy = await tx.arena.update({ where: { id: actor.arenaId }, data, select: { allowNegativeStock: true } });
    await auditFinancialOperation(tx, actor, 'UPDATE', 'Arena', actor.arenaId, 'Política de estoque negativo: ' + (data.allowNegativeStock ? 'permitido' : 'bloqueado'));
    return policy;
  });
}
