import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { loadConfig } from '../src/config/env.js';
import { createDatabase } from '../src/config/database.js';

import { createArena } from '../src/services/plataformaArenaService.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription } from '../src/services/assinaturaService.js';
import {
  generateExpenseRule,
} from '../src/services/geracaoDespesaService.js';

import {
  createExpenseCategory,
  updateExpenseCategory,
} from '../src/services/contaPagarService.js';

import {
  listExpenseOccurrences,
  confirmExpenseOccurrence,
} from '../src/services/ocorrenciaDespesaService.js';

import {
  createExpenseRule,
  getExpenseRule,
  listExpenseRules,
  updateExpenseRule,
  setExpenseRuleStatus,
} from '../src/services/recorrenciaDespesaService.js';

const rollback = new Error('Rollback sintético de recorrências');

const day = value =>
  new Date(`${value}T00:00:00.000Z`);

test('recorrências: cadastro, isolamento, edição e pausas', async () => {
  assert.equal(process.env.NODE_ENV, 'test');

  const config = loadConfig();
  const database = createDatabase(config.databaseUrl);

  try {
    const [destination] = await database.$queryRaw`
      SELECT
        current_database() AS db,
        current_user AS username,
        host(inet_server_addr()) AS address
    `;

    assert.equal(destination.db, 'alla_arena_test');
    assert.equal(destination.username, 'arena_test');
    assert.equal(destination.address, '127.0.0.1');

    await assert.rejects(
      database.$transaction(async tx => {
        const db = new Proxy(tx, {
          get(target, key) {
            if (key === '$transaction') return fn => fn(tx);

            const value = target[key];

            return typeof value === 'function'
              ? value.bind(target)
              : value;
          },
        });

        async function checkDeferred() {
          await tx.$executeRawUnsafe(
            'SET CONSTRAINTS ALL IMMEDIATE'
          );

          await tx.$executeRawUnsafe(
            'SET CONSTRAINTS ALL DEFERRED'
          );
        }

        async function rejectSQL(action) {
          await tx.$executeRawUnsafe('SAVEPOINT rule_case');

          try {
            await assert.rejects(async () => {
              await action();
              await checkDeferred();
            });
          } finally {
            await tx.$executeRawUnsafe(
              'ROLLBACK TO SAVEPOINT rule_case'
            );

            await tx.$executeRawUnsafe(
              'RELEASE SAVEPOINT rule_case'
            );
          }
        }

        const suffix = randomUUID();

        const platform = await tx.platformUser.create({
          data: {
            name: 'Teste recorrências',
            email: `${suffix}@example.invalid`,
            passwordHash: 'sintetico',
          },
        });

        const plan = await createPlan(db, platform.id, {
          name: `Plano ${suffix}`,
          amount: '100.00',
          trialDays: 0,
          toleranceDays: 0,
          userLimit: 10,
          courtLimit: 5,
        });

        async function makeArena(n) {
          const result = await createArena(db, platform.id, {
            name: `Recorrência ${n}`,
            slug: `recorrencia-${n}-${suffix}`,
            ownerName: 'Proprietário',
            ownerEmail: `${n}-${suffix}@example.invalid`,
            ownerPassword: 'Senha sintética exclusiva de teste',
          });

          await assignSubscription(
            db,
            platform.id,
            result.arena.id,
            {
              versionId: plan.versions[0].id,
              status: 'ACTIVE',
            }
          );

          return {
            arenaId: result.arena.id,
            userId: result.owner.id,
          };
        }

        const actor = await makeArena('a');
        const other = await makeArena('b');

        const category = await createExpenseCategory(
          db, actor, { name: 'Aluguel' }
        );

        const externalCategory = await createExpenseCategory(
          db, other, { name: 'Energia' }
        );

        const input = {
          categoryId: category.id,
          description: 'Aluguel mensal',
          mode: 'FIXED',
          frequency: 'MONTHLY',
          fixedAmount: '250.50',
          firstDueDate: '2020-01-31',
          anchorDay: 31,
          operationKey: randomUUID(),
        };

        const rule = await createExpenseRule(db, actor, input);

        assert.equal(rule.fixedAmount, '250.50');
        assert.equal(rule.active, true);

        // Reenvio não duplica a recorrência.
        assert.equal(
          (await createExpenseRule(db, actor, input)).id,
          rule.id
        );

        await assert.rejects(
          createExpenseRule(db, actor, {
            ...input,
            fixedAmount: '300.00',
          }),
          /Chave de operação/
        );

        // Isolamento entre arenas.
        await assert.rejects(
          getExpenseRule(db, other, rule.id),
          /não encontrada/
        );

        await assert.rejects(
          createExpenseRule(db, actor, {
            ...input,
            categoryId: externalCategory.id,
            operationKey: randomUUID(),
          }),
          /não encontrada/
        );

        assert.equal(
          (await listExpenseRules(db, other)).rules.length,
          0
        );

        // Edição com controle de versão.
        const { operationKey, ...fields } = input;

        const updated = await updateExpenseRule(
          db, actor, rule.id,
          {
            ...fields,
            fixedAmount: '280.00',
            expectedUpdatedAt: rule.updatedAt.toISOString(),
          }
        );

        assert.equal(updated.fixedAmount, '280.00');

        await assert.rejects(
          updateExpenseRule(db, actor, rule.id, {
            ...fields,
            expectedUpdatedAt: rule.updatedAt.toISOString(),
          }),
          /Recorrência alterada/
        );

        // Inativação.
        const inactive = await setExpenseRuleStatus(
          db, actor, rule.id,
          {
            active: false,
            expectedUpdatedAt: updated.updatedAt.toISOString(),
          }
        );

        assert.equal(inactive.active, false);

        const pause = await tx.expenseRulePause.findFirst({
          where: {
            arenaId: actor.arenaId,
            ruleId: rule.id,
            resumedOn: null,
          },
        });

        assert.ok(pause);

        await checkDeferred();

        // Reativação encerra o período de inatividade.
        const resumed = await setExpenseRuleStatus(
          db, actor, rule.id,
          {
            active: true,
            expectedUpdatedAt: inactive.updatedAt.toISOString(),
          }
        );

        assert.equal(resumed.active, true);

        const closedPause = await tx.expenseRulePause.findUnique({
          where: { id: pause.id },
        });

        assert.ok(closedPause.resumedOn);

        await checkDeferred();

        // Banco impede alteração de situação sem pausa.
        await rejectSQL(() => tx.expenseRule.update({
          where: { id: rule.id },
          data: { active: false },
        }));

        // Banco impede excluir o histórico.
        await rejectSQL(() => tx.expenseRulePause.delete({
          where: { id: pause.id },
        }));

        // Recorrência variável com período histórico de pausa.
        const variable = await createExpenseRule(db, actor, {
          ...input,
          description: 'Energia',
          mode: 'VARIABLE',
          fixedAmount: null,
          operationKey: randomUUID(),
        });

        const historical = await tx.expenseRulePause.create({
          data: {
            arenaId: actor.arenaId,
            ruleId: variable.id,
            pausedOn: day('2020-02-01'),
          },
        });

        await tx.expenseRulePause.update({
          where: { id: historical.id },
          data: { resumedOn: day('2020-03-01') },
        });

        await checkDeferred();

        const occurrence = {
          arenaId: actor.arenaId,
          ruleId: variable.id,
          categoryId: category.id,
          description: variable.description,
          mode: 'VARIABLE',
          expectedAmount: null,
        };

        // Fevereiro esteve inativo.
        await rejectSQL(() => tx.expenseOccurrence.create({
          data: {
            ...occurrence,
            competenceDate: day('2020-02-01'),
            scheduledDue: day('2020-02-29'),
          },
        }));

        // Março está fora da pausa.
        await tx.expenseOccurrence.create({
          data: {
            ...occurrence,
            competenceDate: day('2020-03-01'),
            scheduledDue: day('2020-03-31'),
          },
        });

        await checkDeferred();

        // Calendário com histórico não pode ser alterado.
        await assert.rejects(
          updateExpenseRule(db, actor, variable.id, {
            ...fields,
            mode: 'VARIABLE',
            fixedAmount: null,
            firstDueDate: '2020-01-15',
            anchorDay: 15,
            expectedUpdatedAt: variable.updatedAt.toISOString(),
          }),
          /nova série/
        );

        // Recorrência fixa com competências atrasadas.
        const fixedGeneration = await createExpenseRule(db, actor, {
        ...input,
        description: 'Geração automática fixa',
        endDate: '2020-04-30',
        operationKey: randomUUID(),
        });

        // Fevereiro foi um período inativo.
        const generationPause = await tx.expenseRulePause.create({
        data: {
            arenaId: actor.arenaId,
            ruleId: fixedGeneration.id,
            pausedOn: day('2020-02-01'),
        },
        });

        await tx.expenseRulePause.update({
        where: { id: generationPause.id },
        data: { resumedOn: day('2020-03-01') },
        });

        const variableGeneration = await createExpenseRule(db, actor, {
        ...input,
        description: 'Geração automática variável',
        mode: 'VARIABLE',
        fixedAmount: null,
        endDate: '2020-03-31',
        operationKey: randomUUID(),
        });

        const movementsBefore = await tx.cashMovement.count({
        where: { arenaId: actor.arenaId },
        });

        // Categoria inativa não interrompe regras existentes.
        await updateExpenseCategory(
        db,
        actor,
        category.id,
        { active: false }
        );

        // Isolamento do gerador.
        assert.deepEqual(
        await generateExpenseRule(
            db,
            other.arenaId,
            fixedGeneration.id
        ),
        {
            generatedOccurrences: 0,
            generatedPayables: 0,
        }
        );

        // Janeiro, março e abril.
        assert.deepEqual(
        await generateExpenseRule(
            db,
            actor.arenaId,
            fixedGeneration.id
        ),
        {
            generatedOccurrences: 3,
            generatedPayables: 3,
        }
        );

        await checkDeferred();

        const generated = await tx.expenseOccurrence.findMany({
        where: {
            arenaId: actor.arenaId,
            ruleId: fixedGeneration.id,
        },

        orderBy: {
            scheduledDue: 'asc',
        },
        });

        assert.deepEqual(
        generated.map(item =>
            item.scheduledDue.toISOString().slice(0, 10)
        ),

        ['2020-01-31', '2020-03-31', '2020-04-30']
        );

        const payables = await tx.payable.findMany({
        where: {
            arenaId: actor.arenaId,
            occurrenceId: {
            in: generated.map(item => item.id),
            },
        },
        });

        assert.equal(payables.length, 3);

        for (const payable of payables) {
        assert.equal(payable.amount.toFixed(2), '250.50');
        assert.equal(payable.createdById, null);
        }

        // Auditoria automática.
        const auditEvents = await tx.auditEvent.findMany({
        where: {
            arenaId: actor.arenaId,

            entityId: {
            in: [
                ...generated.map(item => item.id),
                ...payables.map(item => item.id),
            ],
            },

            systemActor: 'EXPENSE_RECURRENCE',
        },
        });

        assert.equal(auditEvents.length, 6);

        for (const event of auditEvents) {
        assert.equal(event.userId, null);
        assert.equal(event.platformUserId, null);
        }

        // Nova execução não duplica.
        assert.deepEqual(
        await generateExpenseRule(
            db,
            actor.arenaId,
            fixedGeneration.id
        ),
        {
            generatedOccurrences: 0,
            generatedPayables: 0,
        }
        );

        // Recorrência variável gera somente lembretes.
        assert.deepEqual(
        await generateExpenseRule(
            db,
            actor.arenaId,
            variableGeneration.id
        ),
        {
            generatedOccurrences: 3,
            generatedPayables: 0,
        }
        );

        await checkDeferred();

        const reminders = await tx.expenseOccurrence.findMany({
        where: {
            arenaId: actor.arenaId,
            ruleId: variableGeneration.id,
        },

        include: {
            payable: true,
        },
        });

        assert.equal(reminders.length, 3);

        for (const reminder of reminders) {
        assert.equal(reminder.expectedAmount, null);
        assert.equal(reminder.payable, null);
        }

        assert.equal(
        await tx.cashMovement.count({
            where: { arenaId: actor.arenaId },
        }),
        movementsBefore
        );

        // Consultar lembretes pendentes.
        const pending = await listExpenseOccurrences(
          db,
          actor,
          {
            ruleId: variableGeneration.id,
            status: 'PENDING',
          }
        );

        assert.equal(pending.occurrences.length, 3);

        const reminder = pending.occurrences[0];

        const confirmation = {
          amount: '185.90',
          operationKey: randomUUID(),
        };

        // Outra arena não pode confirmar.
        await assert.rejects(
          confirmExpenseOccurrence(
            db,
            other,
            reminder.id,
            confirmation
          ),
          /não encontrada/
        );

        // Informar o valor real.
        const confirmed = await confirmExpenseOccurrence(
          db,
          actor,
          reminder.id,
          confirmation
        );

        assert.equal(confirmed.status, 'GENERATED');
        assert.equal(confirmed.payable.amount, '185.90');

        await checkDeferred();

        // Reenvio retorna a mesma despesa.
        const replay = await confirmExpenseOccurrence(
          db,
          actor,
          reminder.id,
          confirmation
        );

        assert.equal(
          replay.payable.id,
          confirmed.payable.id
        );

        // Impede duplicidade.
        await assert.rejects(
          confirmExpenseOccurrence(
            db,
            actor,
            reminder.id,
            {
              amount: '200.00',
              operationKey: randomUUID(),
            }
          ),
          /já confirmada/
        );

        // Despesa fixa não necessita confirmação.
        await assert.rejects(
          confirmExpenseOccurrence(
            db,
            actor,
            generated[0].id,
            {
              amount: '300.00',
              operationKey: randomUUID(),
            }
          ),
          /não é variável/
        );

        // O valor confirmado preserva a competência e o vencimento.
        const confirmedPayable = await tx.payable.findUnique({
          where: {
            id: confirmed.payable.id,
          },
        });

        assert.equal(
          confirmedPayable.createdById,
          actor.userId
        );

        assert.equal(
          confirmedPayable.competenceDate.toISOString(),
          reminder.competenceDate.toISOString()
        );

        assert.equal(
          confirmedPayable.dueDate.toISOString(),
          reminder.scheduledDue.toISOString()
        );

        assert.equal(
          (await listExpenseOccurrences(db, actor, {
            ruleId: variableGeneration.id,
            status: 'PENDING',
          })).occurrences.length,
          2
        );

        assert.equal(
          await tx.cashMovement.count({
            where: { arenaId: actor.arenaId },
          }),
          movementsBefore
        );

        await checkDeferred();

        throw rollback;
      }, {
        timeout: 60000,
        isolationLevel: 'ReadCommitted',
      }),

      error => error === rollback
    );
  } finally {
    await database.$disconnect();
  }
});