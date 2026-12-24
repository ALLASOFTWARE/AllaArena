import {
  loadFinancialActor,
  withFinancialTransaction,
  auditFinancialOperation,
} from './financeiroAccessService.js';

import { requireOperationalSubscription } from './assinaturaService.js';
import { isValidId } from '../validators/commonValidator.js';
import { parseTeacher, parseTeacherQuery } from '../validators/professorValidator.js';
import { paginationOptions, paginatedResult } from '../utils/pagination.js';

export class TeacherError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function fail(status, message) {
  throw new TeacherError(status, message);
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

const teacherSelect = {
  id: true,
  name: true,
  phone: true,
  note: true,
  active: true,
  version: true,
  createdAt: true,
  updatedAt: true,
};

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

export async function listTeachers(db, actor, input = {}) {
  await loadFinancialActor(db, actor, ['lessons.read']);

  const q = parse(parseTeacherQuery, input);
  const search = q.search;

  const conditions = search ? [
    { name: { contains: search, mode: 'insensitive' } },
  ] : [];

  if (search && /^[\d+()\-\s]+$/.test(search)) {
    const digits = search.replace(/\D/g, '');

    if (digits) {
      conditions.push({ phone: { contains: digits } });
    }
  }

  const records = await db.teacher.findMany({
    where: {
      arenaId: actor.arenaId,

      ...(q.status !== 'ALL' ? {
        active: q.status === 'ACTIVE',
      } : {}),

      ...(conditions.length ? { OR: conditions } : {}),
    },
    select: teacherSelect,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    ...paginationOptions(q.page),
  });

  return paginatedResult(records, q.page, 'teachers');
}

export async function getTeacher(db, actor, id) {
  await loadFinancialActor(db, actor, ['lessons.read']);

  if (!isValidId(id)) fail(404, 'Professor não encontrado');

  const teacher = await db.teacher.findUnique({
    where: scoped(actor, id),
    select: teacherSelect,
  });

  if (!teacher) fail(404, 'Professor não encontrado');

  return teacher;
}

export async function createTeacher(db, actor, input) {
  const data = parse(parseTeacher, input);

  return write(db, actor, async tx => {
    const teacher = await tx.teacher.create({
      data: {
        arenaId: actor.arenaId,
        ...data,
      },
      select: teacherSelect,
    });

    await auditFinancialOperation(
      tx, actor, 'CREATE', 'Teacher', teacher.id
    );

    return teacher;
  });
}

export async function updateTeacher(db, actor, id, input) {
  if (!isValidId(id)) fail(404, 'Professor não encontrado');

  const { expectedVersion, ...data } =
    parse(parseTeacher, input, true);

  return write(db, actor, async tx => {
    const previous = await tx.teacher.findUnique({
      where: scoped(actor, id),
      select: teacherSelect,
    });

    if (!previous) fail(404, 'Professor não encontrado');

    if (previous.version !== expectedVersion) {
      fail(409, 'Professor alterado. Atualize os dados');
    }

    if (!data.active && previous.active) {
      const activeClasses = await tx.lessonClass.count({
        where: {
          arenaId: actor.arenaId,
          teacherId: id,
          active: true,
        },
      });

      if (activeClasses) {
        fail(409, 'Professor possui turmas ativas. Altere o responsável ou inative as turmas');
      }
    }

    const teacher = await tx.teacher.update({
      where: scoped(actor, id),
      data: {
        ...data,
        version: { increment: 1 },
      },
      select: teacherSelect,
    });

    await auditFinancialOperation(
      tx, actor, 'UPDATE', 'Teacher', id
    );

    return teacher;
  });
}
