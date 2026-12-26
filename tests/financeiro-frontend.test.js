import assert from 'node:assert/strict';
import test from 'node:test';

import { differenceText, dueText } from '../frontend/src/utils/financeiro.js';

const today = '2026-12-26';

test('vencimento em palavras para contas em aberto', () => {
  assert.equal(dueText('2026-12-26T00:00:00.000Z', true, today), 'Vence hoje');
  assert.equal(dueText('2026-12-27', true, today), 'Vence amanhã');
  assert.equal(dueText('2026-12-25', true, today), 'Venceu ontem');
  assert.equal(dueText('2026-12-21', true, today), 'Venceu há 5 dias (21/12/2026)');
  assert.equal(dueText('2027-01-02', true, today), 'Vence em 02/01/2027');
});

test('conta quitada ou cancelada não aparece como vencida', () => {
  assert.equal(dueText('2026-12-21', false, today), 'Vencimento 21/12/2026');
});

test('conta sem vencimento ou com data inválida', () => {
  assert.equal(dueText(null, true, today), 'Sem vencimento');
  assert.equal(dueText('inválida', true, today), 'Sem vencimento');
});

test('diferença do fechamento em falta, sobra ou conferida', () => {
  assert.equal(differenceText('-10.00'), 'Falta R$ 10,00');
  assert.equal(differenceText('1250.5'), 'Sobra R$ 1.250,50');
  assert.equal(differenceText('0.00'), 'Confere');
  assert.equal(differenceText('-0.01'), 'Falta R$ 0,01');
  assert.equal(differenceText(null), '—');
});
