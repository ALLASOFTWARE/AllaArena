import {
  loadFinancialActor,
  withFinancialTransaction,
  auditFinancialOperation,
} from './financeiroAccessService.js';

import { requireOperationalSubscription } from './assinaturaService.js';
import { isValidId } from '../validators/commonValidator.js';
import { paginationOptions, paginatedResult } from '../utils/pagination.js';

import * as v from '../validators/aulaValidator.js';

export class LessonError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function fail(status, message) {
  throw new LessonError(status, message);
}

function parse(fn, ...args) {
  try {
    return fn(...args);
  } catch (error) {
    fail(400, error.message);
  }
}

function scoped(actor, id) {
  return {
    arenaId_id: {
      arenaId: actor.arenaId,
      id,
    },
  };
}

function requireId(id) {
  if (!isValidId(id)) fail(404, 'Registro não encontrado');
}

function checkVersion(record, expectedVersion) {
  if (record.version !== expectedVersion) {
    fail(409, 'Registro alterado. Atualize os dados');
  }
}

async function write(db, actor, callback) {
  return withFinancialTransaction(
    db, actor, ['lessons.manage'],
    async (tx, context) => {
      if (!context.permissions.includes('lessons.read')) {
        fail(403, 'Acesso negado');
      }

      await requireOperationalSubscription(tx, actor.arenaId);

      return callback(tx);
    }
  );
}

const planSelect = {
  id: true,
  name: true,
  description: true,
  billingKind: true,
  amount: true,
  dueDay: true,
  active: true,
  version: true,
  createdAt: true,
  updatedAt: true,
};

const classSelect = {
  id: true,
  teacherId: true,
  name: true,
  modality: true,
  description: true,
  kind: true,
  capacity: true,
  active: true,
  version: true,
  createdAt: true,
  updatedAt: true,
  teacher: {
    select: {
      id: true,
      name: true,
      active: true,
    },
  },
};

function planJSON(row) {
  return {
    ...row,
    amount: row.amount.toFixed(2),
  };
}

function activeFilter(status) {
  return status === 'ALL' ? {} : {
    active: status === 'ACTIVE',
  };
}

async function uniquePlanName(tx, actor, name, id = null) {
  const row = await tx.lessonPlan.findFirst({
    where: {
      arenaId: actor.arenaId,
      name: { equals: name, mode: 'insensitive' },
      ...(id ? { id: { not: id } } : {}),
    },
    select: { id: true },
  });

  if (row) fail(409, 'Nome de plano já cadastrado');
}

async function requireTeacher(tx, actor, teacherId, active = true) {
  if (!teacherId) return;

  const teacher = await tx.teacher.findUnique({
    where: scoped(actor, teacherId),
    select: { id: true, active: true },
  });

  if (!teacher) fail(404, 'Professor não encontrado');

  if (active && !teacher.active) {
    fail(409, 'Professor inativo');
  }
}

// PLANOS

export async function listPlans(db, actor, input = {}) {
  await loadFinancialActor(db, actor, ['lessons.read']);

  const q = parse(v.parseLessonQuery, input);

  const rows = await db.lessonPlan.findMany({
    where: {
      arenaId: actor.arenaId,
      ...activeFilter(q.status),

      ...(q.search ? {
        name: { contains: q.search, mode: 'insensitive' },
      } : {}),

      ...(q.billingKind !== 'ALL' ? {
        billingKind: q.billingKind,
      } : {}),
    },
    select: planSelect,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    ...paginationOptions(q.page),
  });

  return paginatedResult(rows.map(planJSON), q.page, 'plans');
}

export async function createPlan(db, actor, input) {
  const data = parse(v.parseLessonPlan, input);

  return write(db, actor, async tx => {
    await uniquePlanName(tx, actor, data.name);

    const row = await tx.lessonPlan.create({
      data: { ...data, arenaId: actor.arenaId },
      select: planSelect,
    });

    await auditFinancialOperation(
      tx, actor, 'CREATE', 'LessonPlan', row.id
    );

    return planJSON(row);
  });
}

export async function updatePlan(db, actor, id, input) {
  requireId(id);

  const { expectedVersion, ...data } =
    parse(v.parseLessonPlan, input, true);

  return write(db, actor, async tx => {
    const previous = await tx.lessonPlan.findUnique({
      where: scoped(actor, id),
    });

    if (!previous) fail(404, 'Plano não encontrado');

    checkVersion(previous, expectedVersion);
    await uniquePlanName(tx, actor, data.name, id);

    const row = await tx.lessonPlan.update({
      where: scoped(actor, id),
      data: { ...data, version: { increment: 1 } },
      select: planSelect,
    });

    await auditFinancialOperation(
      tx, actor, 'UPDATE', 'LessonPlan', id
    );

    return planJSON(row);
  });
}

// TURMAS

export async function listClasses(db, actor, input = {}) {
  await loadFinancialActor(db, actor, ['lessons.read']);

  const q = parse(v.parseLessonQuery, input, true);

  const rows = await db.lessonClass.findMany({
    where: {
      arenaId: actor.arenaId,
      ...activeFilter(q.status),

      ...(q.teacherId ? { teacherId: q.teacherId } : {}),

      ...(q.kind !== 'ALL' ? { kind: q.kind } : {}),

      ...(q.search ? {
        OR: [
          { name: { contains: q.search, mode: 'insensitive' } },
          { modality: { contains: q.search, mode: 'insensitive' } },
        ],
      } : {}),
    },
    select: classSelect,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    ...paginationOptions(q.page),
  });

  return paginatedResult(rows, q.page, 'classes');
}

export async function createClass(db, actor, input) {
  const data = parse(v.parseLessonClass, input);

  return write(db, actor, async tx => {
    await requireTeacher(tx, actor, data.teacherId);

    const row = await tx.lessonClass.create({
      data: { ...data, arenaId: actor.arenaId },
      select: classSelect,
    });

    await auditFinancialOperation(
      tx, actor, 'CREATE', 'LessonClass', row.id
    );

    return row;
  });
}

export async function updateClass(db, actor, id, input) {
  requireId(id);

  const { expectedVersion, ...data } =
    parse(v.parseLessonClass, input, true);

  return write(db, actor, async tx => {
    const previous = await tx.lessonClass.findUnique({
      where: scoped(actor, id),
    });

    if (!previous) fail(404, 'Turma não encontrada');

    checkVersion(previous, expectedVersion);

    await requireTeacher(
      tx, actor, data.teacherId,
      data.active || data.teacherId !== previous.teacherId
    );

    const row = await tx.lessonClass.update({
      where: scoped(actor, id),
      data: { ...data, version: { increment: 1 } },
      select: classSelect,
    });

    await auditFinancialOperation(
      tx, actor, 'UPDATE', 'LessonClass', id
    );

    return row;
  });
}
