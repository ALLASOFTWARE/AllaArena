import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { loadConfig } from '../src/config/env.js';
import { consumeLoginAttempt, cleanupExpiredAuthThrottles } from '../src/services/authThrottleService.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';
import { createUser } from '../src/services/usuarioService.js';
import { createClient, getClient, updateClient } from '../src/services/clienteService.js';
import { createUserSession, resolveUserSession, validCsrf } from '../src/services/sessionService.js';
import { updateRolePermissions, updateUserPermissions, createStockRole } from '../src/services/userAccessService.js';

const ROLLBACK = new Error('rollback de dados sintéticos');
async function withIsolatedTestTransaction(run) {
  const config = loadConfig({ ...process.env, NODE_ENV: 'test' });
  const { PrismaClient } = await import('@prisma/client');
  const { PrismaPg } = await import('@prisma/adapter-pg');
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) });
  try {
    await assert.rejects(db.$transaction(async tx => { await run(tx); throw ROLLBACK; }), error => error === ROLLBACK);
  } finally { await db.$disconnect(); }
}

test('CPF é único por arena e o mesmo CPF é permitido em outra arena', async () => withIsolatedTestTransaction(async tx => {
  const suffix = randomUUID();
  const a = await tx.arena.create({ data: { name: 'Teste A', slug: `a-${suffix}` } });
  const b = await tx.arena.create({ data: { name: 'Teste B', slug: `b-${suffix}` } });
  const cpf = '52998224725';
  await tx.client.create({ data: { arenaId: a.id, name: 'Sintético', cpf } });
  await tx.client.create({ data: { arenaId: b.id, name: 'Sintético', cpf } });
  await assert.rejects(tx.client.create({ data: { arenaId: a.id, name: 'Sintético', cpf } }));
}));

test('banco bloqueia referência de perfil de outra arena', async () => withIsolatedTestTransaction(async tx => {
  const suffix = randomUUID();
  const a = await tx.arena.create({ data: { name: 'Teste A', slug: `a-${suffix}` } });
  const b = await tx.arena.create({ data: { name: 'Teste B', slug: `b-${suffix}` } });
  const role = await tx.role.create({ data: { arenaId: b.id, kind: 'OWNER' } });
  await assert.rejects(tx.user.create({ data: { arenaId: a.id, roleId: role.id, name: 'Teste', email: `${suffix}@example.invalid`, passwordHash: 'ficticio' } }));
}));

test('limite persistido bloqueia a décima primeira tentativa e descarta dados sintéticos', async () => withIsolatedTestTransaction(async tx => {
  const db = { $transaction: fn => fn(tx) };
  const input = { ip: `teste-${randomUUID()}`, slug: `teste-${randomUUID()}`, email: 'teste@example.invalid' };
  for (let attempt = 0; attempt < 10; attempt++) assert.equal(await consumeLoginAttempt(db, input), true);
  assert.equal(await consumeLoginAttempt(db, input), false);
}));

test('limpeza preserva contador ativo e remove somente sintético expirado', async () => withIsolatedTestTransaction(async tx => {
  const expiredKey = randomUUID(), activeKey = randomUUID();
  await tx.authThrottle.createMany({ data: [
    { key: expiredKey, count: 1, expiresAt: new Date('2000-01-01T00:00:00Z') },
    { key: activeKey, count: 1, expiresAt: new Date('2100-01-01T00:00:00Z') },
  ] });
  await cleanupExpiredAuthThrottles(tx);
  assert.equal(await tx.authThrottle.findUnique({ where: { key: expiredKey } }), null);
  assert.ok(await tx.authThrottle.findUnique({ where: { key: activeKey } }));
}));

test('fluxo integrado preserva limites, sessão, auditoria e isolamento de clientes', async () => withIsolatedTestTransaction(async tx => {
  const db = { $transaction: fn => fn(tx), arena: tx.arena, user: tx.user, userSession: tx.userSession, client: tx.client };
  const suffix = randomUUID();
  const platform = await tx.platformUser.create({ data: { name: 'Teste', email: `${suffix}@example.invalid`, passwordHash: 'ficticio' } });
  const makeArena = n => createArena(db, platform.id, { name: `Arena ${n}`, slug: `teste-${n}-${suffix}`, ownerName: 'Proprietário', ownerEmail: `${n}-${suffix}@example.invalid`, ownerPassword: 'senha sintética longa' });
  const a = await makeArena('a'), b = await makeArena('b');
  const actor = { arenaId: a.arena.id, userId: a.owner.id };
  assert.equal((await createStockRole(db, actor)).kind, 'STOCK');
  const plan = await createPlan(db, platform.id, { name: 'Teste', amount: '10.50', trialDays: 0, toleranceDays: 0, userLimit: 2, courtLimit: 1 });
  await assignSubscription(db, platform.id, a.arena.id, { versionId: plan.versions[0].id, status: 'ACTIVE' });
  const role = await tx.role.findUnique({ where: { arenaId_kind: { arenaId: a.arena.id, kind: 'WAITER' } } });
  const worker = await createUser(db, actor, { name: 'Atendente', email: `atendente-${suffix}@example.invalid`, password: 'senha sintética longa', roleId: role.id });
  await assert.rejects(createUser(db, actor, { name: 'Outro', email: `outro-${suffix}@example.invalid`, password: 'senha sintética longa', roleId: role.id }), /Limite de usuários atingido/);
  const issued = await createUserSession(db, { slug: a.arena.slug, email: a.owner.email, password: 'senha sintética longa' });
  const session = await resolveUserSession(db, issued.token);
  assert.equal(session.arenaId, a.arena.id);
  assert.equal(validCsrf(session, issued.csrf), true);
  const workerSession = await createUserSession(db, { slug: a.arena.slug, email: worker.email, password: 'senha sintética longa' });
  await updateRolePermissions(db, actor, role.id, ['clients.read']);
  assert.equal(await resolveUserSession(db, workerSession.token), null);
  await updateUserPermissions(db, actor, worker.id, [{ permission: 'clients.read', allowed: false }]);
  assert.equal((await tx.userPermission.findUnique({ where: { arenaId_userId_permission: { arenaId: a.arena.id, userId: worker.id, permission: 'clients.read' } } })).allowed, false);
  const { client } = await createClient(db, actor, { name: 'Cliente sintético' });
  assert.equal(await getClient(db, { arenaId: b.arena.id, userId: b.owner.id }, client.id), null);
  assert.equal(await updateClient(db, { arenaId: b.arena.id, userId: b.owner.id }, client.id, { name: 'Alteração cruzada' }), null);
  assert.equal((await updateClient(db, actor, client.id, { name: 'Cliente editado' })).client.name, 'Cliente editado');
  assert.ok(await tx.auditEvent.count({ where: { arenaId: a.arena.id, entity: 'Client' } }) >= 2);
}));

test('políticas: tolerância respeita o último dia civil', async () => {
  const { canOperateSubscription } =
    await import('../src/services/assinaturaService.js');

  const subscription = {
    status: 'OVERDUE',
    dueDate: new Date('2026-12-10T00:00:00Z'),
    version: { toleranceDays: 2 },
  };

  assert.equal(
    canOperateSubscription(
      subscription,
      new Date('2026-12-13T02:59:59Z')
    ),
    true
  );

  assert.equal(
    canOperateSubscription(
      subscription,
      new Date('2026-12-13T03:00:00Z')
    ),
    false
  );

  assert.equal(
    canOperateSubscription({
      ...subscription,
      dueDate: null,
    }),
    false
  );

  assert.equal(
    canOperateSubscription({
      ...subscription,
      status: 'TRIAL',
    }),
    true
  );

  assert.equal(
    canOperateSubscription({
      ...subscription,
      status: 'ACTIVE',
    }),
    true
  );

  assert.equal(canOperateSubscription(null), false);
});


test(
  'políticas: PostgreSQL protege hierarquia, suspensão e reativação',
  async () => withIsolatedTestTransaction(async tx => {

    const {
      changeSubscriptionStatus,
      replaceSubscription,
    } = await import('../src/services/assinaturaService.js');

    const { updateUserAccess } =
      await import('../src/services/userAccessService.js');

    const { updateUserProfile } =
      await import('../src/services/usuarioService.js');

    const db = {
      $transaction: fn => fn(tx),
      arena: tx.arena,
      user: tx.user,
      userSession: tx.userSession,
      client: tx.client,
    };

    const suffix = randomUUID();

    // Criar ambiente sintético

    const platform = await tx.platformUser.create({
      data: {
        name: 'Teste políticas',
        email: `politicas-${suffix}@example.invalid`,
        passwordHash: 'ficticio',
      },
    });

    const a = await createArena(db, platform.id, {
      name: 'Arena de teste',
      slug: `politicas-${suffix}`,
      ownerName: 'Proprietário',
      ownerEmail: `owner-${suffix}@example.invalid`,
      ownerPassword: 'senha sintética longa',
    });

    const owner = {
      arenaId: a.arena.id,
      userId: a.owner.id,
    };

    // Criar plano e assinatura

    const plan = await createPlan(db, platform.id, {
      name: 'Plano teste',
      amount: '20.00',
      trialDays: 7,
      toleranceDays: 2,
      userLimit: 8,
      courtLimit: 1,
    });

    const versionId = plan.versions[0].id;

    const subscription = await assignSubscription(
      db,
      platform.id,
      a.arena.id,
      {
        versionId,
        status: 'ACTIVE',
        dueDate: '2000-01-01',
      }
    );

    // Configurar perfis

    const role = kind => tx.role.findUniqueOrThrow({
      where: {
        arenaId_kind: {
          arenaId: a.arena.id,
          kind,
        },
      },
    });

    const adminRole = await role('ADMIN');
    const waiterRole = await role('WAITER');

    await updateRolePermissions(
      db,
      owner,
      adminRole.id,
      [
        'users.manage',
        'users.read',
        'clients.read',
      ]
    );

    await updateRolePermissions(
      db,
      owner,
      waiterRole.id,
      ['clients.read']
    );

    const input = (name, roleId) => ({
      name,
      email: `${name}-${suffix}@example.invalid`,
      password: 'senha sintética longa',
      roleId,
    });

    const adminA = await createUser(
      db, owner, input('admin-a', adminRole.id)
    );

    const adminB = await createUser(
      db, owner, input('admin-b', adminRole.id)
    );

    const worker = await createUser(
      db, owner, input('worker', waiterRole.id)
    );

    const inactive = await createUser(
      db, owner, input('inactive', waiterRole.id)
    );

    const adminActor = {
      arenaId: a.arena.id,
      userId: adminA.id,
    };

    // Funcionário com permissão individual superior

    await updateUserPermissions(db, owner, worker.id, [
      {
        permission: 'audit.read',
        allowed: true,
      },
    ]);

    // Verificar proteção da hierarquia

    await assert.rejects(
      updateUserAccess(db, adminActor, adminB.id, {
        active: false,
      }),
      /Acesso negado/
    );

    await assert.rejects(
      updateUserAccess(db, adminActor, worker.id, {
        active: false,
      }),
      /Acesso negado/
    );

    await assert.rejects(
      updateUserProfile(db, adminActor, worker.id, {
        name: 'Indevido',
      }),
      /Acesso negado/
    );

    await assert.rejects(
      updateUserPermissions(
        db,
        adminActor,
        worker.id,
        [
          {
            permission: 'clients.read',
            allowed: false,
          },
        ]
      ),
      /Acesso negado/
    );

    await assert.rejects(
      updateRolePermissions(
        db,
        adminActor,
        waiterRole.id,
        []
      ),
      /Acesso negado/
    );

    // Inativação autorizada pelo proprietário

    await updateUserAccess(
      db,
      owner,
      inactive.id,
      { active: false }
    );

    const issued = await createUserSession(db, {
      slug: a.arena.slug,
      email: a.owner.email,
      password: 'senha sintética longa',
    });

    assert.ok(issued);

    const { client } = await createClient(
      db,
      owner,
      { name: 'Cliente sintético' }
    );

    // Bloquear operações de usuários sem vigência

    for (const status of [
      'SUSPENDED',
      'CANCELED',
      'OVERDUE',
    ]) {
      await changeSubscriptionStatus(
        db,
        platform.id,
        a.arena.id,
        subscription.id,
        status
      );

      await assert.rejects(
        createUser(
          db,
          owner,
          input('blocked', waiterRole.id)
        ),
        /Assinatura vigente necessária/
      );

      await assert.rejects(
        updateUserAccess(
          db,
          owner,
          inactive.id,
          { active: true }
        ),
        /Assinatura vigente necessária/
      );
    }

    // Preservar sessão e consulta dos dados

    assert.ok(
      await resolveUserSession(db, issued.token)
    );

    assert.ok(
      await getClient(db, owner, client.id)
    );

    // Verificar funcionamento dentro da tolerância

    await replaceSubscription(
      db,
      platform.id,
      a.arena.id,
      subscription.id,
      {
        versionId,
        status: 'OVERDUE',
        dueDate: new Date().toISOString().slice(0, 10),
      }
    );

    assert.equal(
      (
        await updateUserAccess(
          db,
          owner,
          inactive.id,
          { active: true }
        )
      ).active,
      true
    );

    assert.ok(
      await createUser(
        db,
        owner,
        input('allowed', waiterRole.id)
      )
    );
  })
);