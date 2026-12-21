import { Prisma } from '@prisma/client';
import {
  parseExpenseCategoryCreate, parseExpenseCategoryUpdate, parseExpenseCategoryQuery,
  parsePayableCreate, parsePayableUpdate, parsePayableCancel, parsePayableQuery,
} from '../validators/contaPagarValidator.js';
import { parseChargeId } from '../validators/cobrancaValidator.js';
import { moneyToCents } from '../validators/caixaValidator.js';
import { paginationOptions, paginatedResult } from '../utils/pagination.js';
import { loadFinancialActor, withFinancialTransaction, auditFinancialOperation } from './financeiroAccessService.js';
import { requireOperationalSubscription } from './assinaturaService.js';

const scoped = (actor, id) => ({ arenaId_id: { arenaId: actor.arenaId, id } });

async function write(db, actor, permission, callback) {
  return withFinancialTransaction(db, actor, [permission], callback);
}

async function category(db, actor, id, mustBeActive = false) {
  const record = await db.expenseCategory.findUnique({ where: scoped(actor, id) });
  if (!record) throw new Error('Categoria de despesa não encontrada');
  if (mustBeActive && !record.active) throw new Error('Categoria de despesa inativa');
  return record;
}

async function uniqueName(tx, actor, name, id = null) {
  const existing = await tx.expenseCategory.findFirst({ where: {
    arenaId: actor.arenaId, name: { equals: name, mode: 'insensitive' },
    ...(id ? { id: { not: id } } : {}),
  }, select: { id: true } });
  if (existing) throw new Error('Categoria de despesa já cadastrada');
}

export async function listExpenseCategories(db, actor, input = {}) {
  const q = parseExpenseCategoryQuery(input);
  await loadFinancialActor(db, actor, ['payables.read']);
  const items = await db.expenseCategory.findMany({
    where: {
      arenaId: actor.arenaId,
      ...(q.search ? { name: { contains: q.search, mode: 'insensitive' } } : {}),
      ...(q.status === 'ALL' ? {} : { active: q.status === 'ACTIVE' }),
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    ...paginationOptions(q.page),
  });
  return paginatedResult(items, q.page, 'categories');
}

export async function createExpenseCategory(db, actor, input) {
  const data = parseExpenseCategoryCreate(input);
  return write(db, actor, 'expenses.categories.manage', async tx => {
    await requireOperationalSubscription(tx, actor.arenaId);
    await uniqueName(tx, actor, data.name);
    const record = await tx.expenseCategory.create({ data: { arenaId: actor.arenaId, ...data } });
    await auditFinancialOperation(tx, actor, 'CREATE', 'ExpenseCategory', record.id);
    return record;
  });
}

export async function updateExpenseCategory(db, actor, inputId, input) {
  const id = parseChargeId(inputId);
  const data = parseExpenseCategoryUpdate(input);
  return write(db, actor, 'expenses.categories.manage', async tx => {
    await requireOperationalSubscription(tx, actor.arenaId);
    await category(tx, actor, id);
    if (data.name) await uniqueName(tx, actor, data.name, id);
    const record = await tx.expenseCategory.update({ where: scoped(actor, id), data });
    await auditFinancialOperation(tx, actor, 'UPDATE', 'ExpenseCategory', id);
    return record;
  });
}

// Um único cálculo de saldo para consulta individual, lista e resumo.
// O valor líquido desconta somente os estornos da alocação original.
function balanceQuery(actor, q = {}, id = null) {
  const filters = [
    Prisma.sql`p."arenaId" = ${actor.arenaId}::uuid`,
  ];
  if (id) filters.push(Prisma.sql`p."id" = ${id}::uuid`);
  if (q.categoryId) filters.push(Prisma.sql`p."categoryId" = ${q.categoryId}::uuid`);
  if (q.from) filters.push(Prisma.sql`p."competenceDate" >= ${q.from.toISOString().slice(0, 10)}::date`);
  if (q.to) filters.push(Prisma.sql`p."competenceDate" <= ${q.to.toISOString().slice(0, 10)}::date`);
  if (q.search) filters.push(Prisma.sql`(
    strpos(lower(p."description"), lower(${q.search})) > 0
    OR strpos(lower(COALESCE(p."beneficiary", '')), lower(${q.search})) > 0
    OR strpos(lower(c."name"), lower(${q.search})) > 0
  )`);
  return Prisma.sql`
    WITH balances AS (
      SELECT p."id", p."arenaId", p."categoryId", p."occurrenceId", p."createdById",
        p."description", p."beneficiary", p."amount", p."competenceDate", p."dueDate",
        p."status"::text AS "status", p."createdAt", p."updatedAt",
        p."canceledAt", p."canceledById", p."cancelReason",
        jsonb_build_object('id', c."id", 'name', c."name", 'active', c."active") AS category,
        CASE WHEN u."id" IS NULL THEN NULL ELSE jsonb_build_object('id', u."id", 'name', u."name") END AS creator,
        CASE WHEN v."id" IS NULL THEN NULL ELSE jsonb_build_object('id', v."id", 'name', v."name") END AS "canceledBy",
        COALESCE(a.paid, 0) AS "paidAmount",
        CASE WHEN p."status" = 'CANCELED' THEN 0 ELSE p."amount" - COALESCE(a.paid, 0) END AS "outstandingAmount"
      FROM "Payable" p
      JOIN "ExpenseCategory" c ON c."arenaId" = p."arenaId" AND c."id" = p."categoryId"
      LEFT JOIN "User" u ON u."arenaId" = p."arenaId" AND u."id" = p."createdById"
      LEFT JOIN "User" v ON v."arenaId" = p."arenaId" AND v."id" = p."canceledById"
      LEFT JOIN LATERAL (
        SELECT SUM(pa."netAmount") AS paid FROM "PayablePaymentAllocationBalance" pa
        WHERE pa."arenaId" = p."arenaId" AND pa."payableId" = p."id"
      ) a ON true
      WHERE ${Prisma.join(filters, ' AND ')}
    ), classified AS (
      SELECT *,
        ("outstandingAmount" > 0 AND "dueDate" IS NOT NULL AND
          "dueDate" < (CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date) AS "isOverdue",
        CASE WHEN "status" = 'CANCELED' THEN 'CANCELED'
          WHEN "outstandingAmount" = 0 THEN 'PAID'
          WHEN "paidAmount" > 0 THEN 'PARTIAL'
          WHEN "dueDate" < (CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date THEN 'OVERDUE'
          ELSE 'PENDING' END AS "financialStatus"
      FROM balances
    )`;
}

function serialize(record) {
  return { ...record,
    amount: record.amount.toFixed(2),
    paidAmount: record.paidAmount.toFixed(2),
    outstandingAmount: record.outstandingAmount.toFixed(2),
  };
}

function statusFilter(status) {
  if (status === 'ALL') return Prisma.empty;
  if (status === 'OPEN') return Prisma.sql`WHERE "outstandingAmount" > 0`;
  if (status === 'OVERDUE') return Prisma.sql`WHERE "isOverdue"`;
  return Prisma.sql`WHERE "financialStatus" = ${status}`;
}

async function readOne(db, actor, id) {
  const [record] = await db.$queryRaw(Prisma.sql`
    ${balanceQuery(actor, {}, id)} SELECT * FROM classified
  `);
  if (!record) throw new Error('Conta a pagar não encontrada');
  return serialize(record);
}

export async function getPayable(db, actor, inputId) {
  const id = parseChargeId(inputId);
  await loadFinancialActor(db, actor, ['payables.read']);
  return readOne(db, actor, id);
}

export async function listPayables(db, actor, input = {}) {
  const q = parsePayableQuery(input);
  await loadFinancialActor(db, actor, ['payables.read']);
  const { skip, take } = paginationOptions(q.page);
  const records = await db.$queryRaw(Prisma.sql`
    ${balanceQuery(actor, q)} SELECT * FROM classified
    ${statusFilter(q.status)}
    ORDER BY "competenceDate" DESC, "createdAt" DESC, "id" DESC
    LIMIT ${take} OFFSET ${skip}
  `);
  return paginatedResult(records.map(serialize), q.page, 'payables');
}

export async function getPayableSummary(db, actor, input = {}) {
  const q = parsePayableQuery(input);
  await loadFinancialActor(db, actor, ['payables.read']);
  const [summary] = await db.$queryRaw(Prisma.sql`
    ${balanceQuery(actor, q)}
    SELECT COUNT(*)::int AS "totalCount",
      (COUNT(*) FILTER (WHERE "outstandingAmount" > 0))::int AS "openCount",
      (COUNT(*) FILTER (WHERE "isOverdue"))::int AS "overdueCount",
      (COUNT(*) FILTER (WHERE "financialStatus" = 'PAID'))::int AS "paidCount",
      (COUNT(*) FILTER (WHERE "financialStatus" = 'CANCELED'))::int AS "canceledCount",
      COALESCE(SUM("amount") FILTER (WHERE "status" = 'ACTIVE'), 0) AS "totalOriginalAmount",
      COALESCE(SUM("paidAmount"), 0) AS "totalPaidAmount",
      COALESCE(SUM("outstandingAmount"), 0) AS "totalOutstandingAmount",
      COALESCE(SUM("outstandingAmount") FILTER (WHERE "isOverdue"), 0) AS "overdueOutstandingAmount"
    FROM classified
  `);
  // Resumos podem somar mais de uma coluna Decimal(18,2).
  for (const field of ['totalOriginalAmount', 'totalPaidAmount', 'totalOutstandingAmount', 'overdueOutstandingAmount']) {
    summary[field] = summary[field].toFixed(2);
  }
  return summary;
}

function sameCreate(record, actor, data) {
  return record.createdById === actor.userId && record.occurrenceId === null &&
    record.categoryId === data.categoryId && record.description === data.description &&
    record.beneficiary === data.beneficiary &&
    moneyToCents(record.amount.toString()) === moneyToCents(data.amount) &&
    record.competenceDate.getTime() === data.competenceDate.getTime() &&
    (record.dueDate?.getTime() ?? null) === (data.dueDate?.getTime() ?? null);
}

export async function createPayable(db, actor, input) {
  const data = parsePayableCreate(input);
  return write(db, actor, 'payables.create', async tx => {
    const previous = await tx.payable.findUnique({ where: {
      arenaId_operationKey: { arenaId: actor.arenaId, operationKey: data.operationKey },
    } });
    if (previous) {
      if (!sameCreate(previous, actor, data)) throw new Error('Chave de operação já utilizada');
      return readOne(tx, actor, previous.id);
    }
    await requireOperationalSubscription(tx, actor.arenaId);
    await category(tx, actor, data.categoryId, true);
    const record = await tx.payable.create({ data: { arenaId: actor.arenaId, createdById: actor.userId, ...data } });
    await auditFinancialOperation(tx, actor, 'CREATE', 'Payable', record.id);
    return readOne(tx, actor, record.id);
  });
}

async function loadPayable(tx, actor, id) {
  const record = await tx.payable.findUnique({
    where: scoped(actor, id), include: { _count: { select: { allocations: true } } },
  });
  if (!record) throw new Error('Conta a pagar não encontrada');
  return record;
}

function editable(record) {
  if (record.status !== 'ACTIVE') throw new Error('Conta a pagar já cancelada');
  if (record._count.allocations > 0) throw new Error('Conta a pagar com histórico de pagamentos');
}

export async function updatePayable(db, actor, inputId, input) {
  const id = parseChargeId(inputId);
  const { expectedUpdatedAt, ...data } = parsePayableUpdate(input);
  return write(db, actor, 'payables.update', async tx => {
    await requireOperationalSubscription(tx, actor.arenaId);
    const record = await loadPayable(tx, actor, id);
    editable(record);
    if (record.occurrenceId) throw new Error('Conta recorrente deve ser ajustada no módulo de origem');
    if (record.updatedAt.toISOString() !== expectedUpdatedAt) throw new Error('Conta alterada. Atualize os dados');
    if (data.categoryId && data.categoryId !== record.categoryId) await category(tx, actor, data.categoryId, true);
    await tx.payable.update({ where: scoped(actor, id), data: {
      ...data, updatedAt: new Date(Math.max(Date.now(), record.updatedAt.getTime() + 1)),
    } });
    await auditFinancialOperation(tx, actor, 'UPDATE', 'Payable', id);
    return readOne(tx, actor, id);
  });
}

export async function cancelPayable(db, actor, inputId, input) {
  const id = parseChargeId(inputId);
  const data = parsePayableCancel(input);
  return write(db, actor, 'payables.cancel', async tx => {
    const record = await loadPayable(tx, actor, id);
    if (record.status === 'CANCELED' && record.cancelKey === data.cancelKey) {
      if (record.canceledById !== actor.userId || record.cancelReason !== data.cancelReason) {
        throw new Error('Chave de operação já utilizada');
      }
      return readOne(tx, actor, id);
    }
    await requireOperationalSubscription(tx, actor.arenaId);
    editable(record);
    const used = await tx.payable.findUnique({ where: {
      arenaId_cancelKey: { arenaId: actor.arenaId, cancelKey: data.cancelKey },
    }, select: { id: true } });
    if (used) throw new Error('Chave de operação já utilizada');
    await tx.payable.update({ where: scoped(actor, id), data: {
      ...data, status: 'CANCELED', canceledById: actor.userId,
      canceledAt: new Date(Math.max(Date.now(), record.createdAt.getTime())),
    } });
    await auditFinancialOperation(tx, actor, 'CANCEL', 'Payable', id, data.cancelReason);
    return readOne(tx, actor, id);
  });
}
