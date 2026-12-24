import test from 'node:test';
import assert from 'node:assert/strict';

import {
  saleQuantityInput,
  stepSaleQuantity,
} from '../frontend/src/utils/comandas.js';

test('quantidade inteira não termina com vírgula', () => {
  assert.equal(saleQuantityInput('3.000'), '3');
  assert.equal(saleQuantityInput('3,'), '3');
  assert.equal(stepSaleQuantity('1', 1), '2');
  assert.equal(stepSaleQuantity('2', 1), '3');
  assert.equal(stepSaleQuantity('3', -1), '2');
  assert.equal(stepSaleQuantity('1', -1), '1');
});

test('quantidade fracionada preserva a precisão', () => {
  assert.equal(saleQuantityInput('1.500'), '1,5');
  assert.equal(saleQuantityInput('0.125'), '0,125');
  assert.equal(stepSaleQuantity('1,5', 1), '2,5');
  assert.equal(stepSaleQuantity('2,5', -1), '1,5');
});
