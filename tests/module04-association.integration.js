import { todayBrazil as associationToday } from '../src/utils/mensalidade.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDatabase} from '../src/config/database.js';
import {loadConfig} from '../src/config/env.js';
import {createArena} from '../src/services/plataformaArenaService.js';
import {createPlan} from '../src/services/planoService.js';
import {assignSubscription} from '../src/services/assinaturaService.js';
import * as service from '../src/services/associacaoService.js';

const rollback=new Error('Rollback sintético de associação');
test('associação: planos, grupos, clientes, valores, permissões e isolamento',async()=>{
  assert.equal(process.env.NODE_ENV,'test');
  const config=loadConfig();
  const database=createDatabase(config.databaseUrl);
  try {
    const [dest]=await database.$queryRaw`SELECT current_database() AS db, current_user AS username, host(inet_server_addr()) AS address`;
    assert.equal(dest.db,'alla_arena_test');
    assert.equal(dest.username,'arena_test');
    assert.equal(dest.address,'127.0.0.1');
    await assert.rejects(database.$transaction(async tx=>{
      const db=new Proxy(tx,{get(target,key){
        if(key==='$transaction') return fn=>fn(tx);
        const value=target[key]; return typeof value==='function'?value.bind(target):value;
      }});
      const suffix=randomUUID();
      const platform=await tx.platformUser.create({data:{name:'Teste vendas',email:suffix+'@example.invalid',passwordHash:'sintetico'}});
      const plan=await createPlan(db,platform.id,{name:'Plano '+suffix,amount:'100.00',trialDays:0,toleranceDays:0,userLimit:10,courtLimit:5});
      async function arena(n){
        const result=await createArena(db,platform.id,{name:'Venda '+n,slug:'sale-'+n+'-'+suffix,ownerName:'Dono',ownerEmail:n+'-'+suffix+'@example.invalid',ownerPassword:'Senha sintética exclusiva de teste'});
        await assignSubscription(db,platform.id,result.arena.id,{versionId:plan.versions[0].id,status:'ACTIVE'});
        return {arenaId:result.arena.id,userId:result.owner.id};
      }
      const actor=await arena('a'),other=await arena('b');

      const client = await tx.client.create({
        data: {
          arenaId: actor.arenaId,
          name: 'Associado',
        },
      });

      const foreign = await tx.client.create({
        data: {
          arenaId: other.arenaId,
          name: 'Externo',
        },
      });

      const planInput = {
        name: 'Plano mensal',
        amount: '60.00',
        dueDay: 31,
      };

      const p = await service.createPlan(
        db, actor, planInput
      );

      const foreignPlan = await service.createPlan(
        db, other, planInput
      );

      const groupInput = {
        name: 'Grupo A',
        planId: p.id,
        schedules: [
          {
            weekDay: 1,
            startMinute: 1080,
            endMinute: 1200,
          },
        ],
      };

      await assert.rejects(
        service.createGroup(db, actor, {
          ...groupInput,
          planId: foreignPlan.id,
        }),
        /Plano não encontrado/
      );

      const g = await service.createGroup(
        db, actor, groupInput
      );

      const input = {
        clientId: client.id,
        groupId: g.id,
        startsOn: associationToday().toISOString().slice(0, 10),
        firstMonthAmount: '30.00',
      };

      await assert.rejects(
        service.createMember(db, actor, {
          ...input,
          clientId: foreign.id,
        }),
        /Cliente não encontrado/
      );

      const m = await service.createMember(
        db, actor, input
      );

      assert.equal(m.monthlyAmount, '60.00');
      assert.equal(m.firstMonthAmount, '30.00');
      assert.equal(m.dueDay, 31);

      const automaticCharges = await tx.charge.findMany({
        where: {
          arenaId: actor.arenaId,
          clientId: client.id,
          category: 'MEMBERSHIP',
        },
      });

      assert.equal(automaticCharges.length, 1);
      assert.equal(
        automaticCharges[0].amount.toFixed(2),
        '30.00'
      );

      await assert.rejects(
        service.createMember(db, actor, input),
        /já possui vínculo/
      );

      await service.updatePlan(db, actor, p.id, {
        ...planInput,
        amount: '90.00',
        active: true,
        expectedUpdatedAt: p.updatedAt.toISOString(),
      });

      assert.equal(
        (await service.listMembers(db, actor))
          .members[0].monthlyAmount,
        '60.00'
      );

      assert.equal(
        (await service.listMembers(db, other))
          .members.length,
        0
      );

      const role = await tx.role.findUniqueOrThrow({
        where: {
          arenaId_kind: {
            arenaId: actor.arenaId,
            kind: 'WAITER',
          },
        },
      });

      const waiter = await tx.user.create({
        data: {
          arenaId: actor.arenaId,
          roleId: role.id,
          name: 'Garçom',
          email: 'waiter-' + suffix + '@example.invalid',
          passwordHash: 'sintetico',
        },
      });

      await assert.rejects(
        service.listPlans(db, {
          arenaId: actor.arenaId,
          userId: waiter.id,
        }),
        /Acesso negado/
      );

      assert.equal(
        await tx.charge.count({
          where: { arenaId: actor.arenaId },
        }),
        1
      );

      await tx.$executeRawUnsafe(
        'SET CONSTRAINTS ALL IMMEDIATE'
      );

      throw rollback;

    }, {
      isolationLevel: 'ReadCommitted',
      timeout: 60000,
    }), error => error === rollback);

  } finally {
    await database.$disconnect();
  }
});
