import {
  normalizeCpf,
  normalizePhone,
} from '../validators/clienteValidator.js';

function parseInput(input) {
  if (!input || typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 200) throw new Error('Nome inválido');
  if (input.notes != null && (typeof input.notes !== 'string' || input.notes.length > 4000)) throw new Error('Observações inválidas');
  let birthDate = null;
  if (input.birthDate != null && input.birthDate !== '') {
    if (typeof input.birthDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.birthDate)) throw new Error('Data inválida');
    birthDate = new Date(`${input.birthDate}T00:00:00.000Z`);
    if (Number.isNaN(birthDate.valueOf()) || birthDate.toISOString().slice(0, 10) !== input.birthDate) throw new Error('Data inválida');
  }
  let creditLimit = null;
  if (input.creditLimit != null && input.creditLimit !== '') {
    if (typeof input.creditLimit !== 'string' || !/^\d{1,16}(?:\.\d{1,2})?$/.test(input.creditLimit)) throw new Error('Limite inválido');
    creditLimit = input.creditLimit;
  }
  return { name: input.name.trim(), cpf: normalizeCpf(input.cpf), phone: normalizePhone(input.phone), birthDate, notes: input.notes ?? null, creditLimit };
}

export async function createClient(db, actor, input) {
  const values = parseInput(input);
  return db.$transaction(async tx => {
    const possibleDuplicate = values.phone ? await tx.client.count({ where: { arenaId: actor.arenaId, phone: values.phone } }) > 0 : false;
    const client = await tx.client.create({ data: { ...values, arenaId: actor.arenaId } });
    await tx.auditEvent.create({ data: { arenaId: actor.arenaId, userId: actor.userId, action: 'CREATE', entity: 'Client', entityId: client.id } });
    return { client, possibleDuplicate };
  });
}

export async function getClient(db, actor, id) {
  return db.client.findFirst({ where: { id, arenaId: actor.arenaId } });
}

export async function updateClient(db, actor, id, input) {
  const allowed = ['name', 'cpf', 'phone', 'birthDate', 'notes', 'creditLimit', 'active'];
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length === 0 ||
      Object.keys(input).some(key => !allowed.includes(key)) || ('active' in input && typeof input.active !== 'boolean')) throw new Error('Dados inválidos');
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Client" WHERE id = ${id}::uuid AND "arenaId" = ${actor.arenaId}::uuid FOR UPDATE`;
    const previous = await tx.client.findUnique({ where: { arenaId_id: { arenaId: actor.arenaId, id } } });
    if (!previous) return null;
    const values = parseInput({ name: previous.name, cpf: previous.cpf, phone: previous.phone,
      birthDate: previous.birthDate?.toISOString().slice(0, 10) ?? null,
      notes: previous.notes, creditLimit: previous.creditLimit?.toString() ?? null, ...input });
    const possibleDuplicate = values.phone ? await tx.client.count({ where: { arenaId: actor.arenaId, phone: values.phone, id: { not: id } } }) > 0 : false;
    const client = await tx.client.update({ where: { arenaId_id: { arenaId: actor.arenaId, id } }, data: { ...values, ...('active' in input ? { active: input.active } : {}) } });
    await tx.auditEvent.create({ data: { arenaId: actor.arenaId, userId: actor.userId, action: 'UPDATE', entity: 'Client', entityId: id } });
    return { client, possibleDuplicate };
  });
}

export async function listClients(
  db,
  actor,
  { page = 1, search = '' } = {}
) {
  const term = search.trim();

  const clients = await db.client.findMany({
    where: {
      arenaId: actor.arenaId,

      ...(term
        ? {
            OR: [
              {
                name: {
                  contains: term,
                  mode: 'insensitive',
                },
              },
              {
                phone: {
                  contains: term,
                },
              },
              {
                cpf: {
                  contains: term,
                },
              },
            ],
          }
        : {}),
    },

    orderBy: [
      { createdAt: 'desc' },
      { id: 'desc' },
    ],

    skip: (page - 1) * 50,
    take: 51,
  });

  return {
    clients: clients.slice(0, 50),
    page,
    hasMore: clients.length > 50,
  };
}
