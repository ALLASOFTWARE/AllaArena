import test from 'node:test';
import assert from 'node:assert/strict';

import { dayUseDetails, dayUseInput, dayUseLine, unitLabel, wholePeople } from '../frontend/src/utils/dayUse.js';
import { parseDayUseAdd } from '../src/validators/comandaValidator.js';

const settings = { price: '40.00', version: 3 };
const base = { quantity: '2', date: '2026-12-28' };

test('Day Use: lançamento simples usa o preço padrão e é aceito pelo backend', () => {
  const { unitPrice, ...input } = dayUseInput(base, settings);
  assert.equal(unitPrice, '40.00');
  assert.equal(input.unitPriceOverride, null);
  assert.equal(input.expectedSettingsVersion, 3);
  const parsed = parseDayUseAdd({ ...input, expectedVersion: 1, operationKey: '7d3f3b0e-5f0f-4c53-9a55-3f4d9f3d1c11' });
  assert.equal(parsed.quantity, '2.000');
  assert.equal(parsed.startMinute, null);
});

test('Day Use: preço igual ao padrão não conta como alteração', () => {
  assert.equal(dayUseInput({ ...base, price: '40,00' }, settings).unitPriceOverride, null);
  const custom = dayUseInput({ ...base, price: '30' }, settings);
  assert.equal(custom.unitPriceOverride, '30.00');
  assert.equal(custom.unitPrice, '30.00');
  assert.throws(() => dayUseInput({ ...base, price: '0' }, settings));
});

test('Day Use: valida pessoas, data e horário', () => {
  assert.throws(() => wholePeople('2.500'), /inteiro/);
  assert.throws(() => dayUseInput({ ...base, quantity: '0' }, settings));
  assert.throws(() => dayUseInput({ ...base, date: '' }, settings), /data/);
  assert.throws(() => dayUseInput({ ...base, start: '14:00' }, settings), /início e o fim/);
  assert.throws(() => dayUseInput({ ...base, start: '18:00', end: '14:00' }, settings), /depois/);
  const timed = dayUseInput({ ...base, start: '14:00', end: '18:30' }, settings);
  assert.deepEqual([timed.startMinute, timed.endMinute], [840, 1110]);
});

test('Day Use: soma apenas na linha com mesma data, horário e preço', () => {
  const line = { id: 'a', itemKind: 'DAY_USE', dayUseDate: '2026-12-28T00:00:00.000Z', dayUseStartMinute: null, dayUseEndMinute: null, unitPrice: '40.00' };
  const items = [{ id: 'p', itemKind: 'PRODUCT', unitPrice: '40.00' }, line];
  assert.equal(dayUseLine(items, dayUseInput(base, settings)), line);
  for (const change of [{ date: '2026-12-29' }, { start: '14:00', end: '18:00' }, { price: '30' }]) {
    assert.equal(dayUseLine(items, dayUseInput({ ...base, ...change }, settings)), undefined);
  }
  assert.equal(dayUseDetails(line, '2026-12-28'), 'Hoje');
  assert.deepEqual([unitLabel('pessoa', '1.000'), unitLabel('pessoa', '2.000'), unitLabel('UN', '2.000')], ['pessoa', 'pessoas', 'UN']);
  assert.equal(dayUseDetails({ ...line, dayUseStartMinute: 840, dayUseEndMinute: 1080 }, '2026-12-27'), '28/12/2026, 14:00 às 18:00');
});
