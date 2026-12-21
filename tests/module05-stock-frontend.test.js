import test from 'node:test';
import assert from 'node:assert/strict';
import { stockQuantity, stockMilli, formatQuantity, movementPreview, stockPrice } from '../frontend/src/utils/estoque.js';

test('estoque UI: formatação brasileira preserva quantidades e sinal', () => {
  assert.equal(stockQuantity('2,125'), '2.125');
  assert.equal(stockQuantity('0'), '0.000');
  assert.equal(formatQuantity('-1000.105'), '-1.000,105');
  assert.equal(stockMilli('999999999999999.999'), 999999999999999999n);
  for (const input of ['1,0001','-1','1.000,00','1e2','']) assert.throws(() => stockQuantity(input));
});
test('estoque UI: saída superior ao saldo permite negativo e gera aviso', () => {
  assert.deepEqual(movementPreview('3.500','EXIT','5'), {
    delta:'-5.000',next:'-1.500',negative:true,unchanged:false,blocked:false,
  });
  assert.equal(movementPreview('3','EXIT','5',false).blocked,true);
  assert.equal(movementPreview('-3','ENTRY','1',false).blocked,false);
});
test('estoque UI: ajuste informa quantidade física, não diferença', () => {
  assert.equal(movementPreview('7.001','ADJUSTMENT','3,125').delta,'-3.876');
  assert.equal(movementPreview('7.001','ADJUSTMENT','7,001').unchanged,true);
  assert.equal(movementPreview('1','ADJUSTMENT','0').next,'0.000');
});

test('produto UI: preço em reais é preservado em decimal exato', () => {
  assert.equal(stockPrice('4,00'), '4.00');
  assert.equal(stockPrice('1234567890123456.01'), '1234567890123456.01');
  assert.equal(stockPrice('0'), '0.00');
  for (const input of ['1,234','-1','1e2','']) assert.throws(() => stockPrice(input));
});
