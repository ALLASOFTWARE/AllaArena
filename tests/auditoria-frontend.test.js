import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

import {
  auditActor, auditDayLabel, auditEntities, describeAudit, groupAuditByDay,
} from '../frontend/src/utils/auditoria.js';

const listed = new Set(auditEntities.flatMap(([, options]) => options.map(([value]) => value)));
const platformOnly = new Set(['PlatformUser', 'PlatformSession', 'SaasPlan']);

test('todo tipo de registro auditado na arena pode ser filtrado', () => {
  const source = readdirSync('src/services').map(file => readFileSync(`src/services/${file}`, 'utf8')).join('\n');
  const recorded = new Set([
    ...[...source.matchAll(/(?:auditFinancialOperation|auditCash|auditAutomatic)\(\s*tx,\s*\w+,[^;]*?'([A-Z][a-z][A-Za-z]+)'/g)].map(match => match[1]),
    ...[...source.matchAll(/entity: '([A-Za-z]+)'/g)].map(match => match[1]),
  ]);
  assert.ok(recorded.size > 25);
  assert.deepEqual([...recorded].filter(entity => !listed.has(entity) && !platformOnly.has(entity)), []);
});

test('operações viram frases', () => {
  assert.equal(describeAudit({ action: 'CREATE', entity: 'Client' }), 'cadastrou um cliente');
  assert.equal(describeAudit({ action: 'CLOSE', entity: 'SalesOrder' }), 'fechou uma comanda ou venda');
  assert.equal(describeAudit({ action: 'CASH_WITHDRAWAL', entity: 'CashMovement' }), 'fez uma sangria de caixa');
  assert.equal(describeAudit({ action: 'SUBSCRIPTION_ACTIVE_TO_SUSPENDED', entity: 'Subscription' }), 'alterou a assinatura da arena');
  assert.equal(describeAudit({ action: 'NOVA', entity: 'Desconhecida' }), 'registrou uma operação');
});

test('identifica quem fez a operação', () => {
  assert.equal(auditActor({ systemActor: 'LESSON_RECURRENCE' }), 'Sistema');
  assert.equal(auditActor({ user: { name: 'Pessoa Exemplo' } }), 'Pessoa Exemplo');
  assert.equal(auditActor({}), 'Autor não identificado');
});

test('agrupa por dia mantendo a ordem', () => {
  const now = new Date(2026, 11, 28, 10);
  const at = (...parts) => new Date(...parts).toISOString();
  const days = groupAuditByDay([
    { createdAt: at(2026, 11, 28, 9) }, { createdAt: at(2026, 11, 28, 1) }, { createdAt: at(2026, 11, 27, 23) }, { createdAt: at(2026, 11, 26, 8) },
  ], now);
  assert.deepEqual(days.map(day => [day.label, day.events.length]), [['Hoje', 2], ['Ontem', 1], ['Sábado, 26 de dezembro', 1]]);
  assert.match(auditDayLabel(new Date(2025, 0, 2), now), /2025$/);
});
