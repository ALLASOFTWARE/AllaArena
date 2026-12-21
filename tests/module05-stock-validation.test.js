import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProductCreate, parseProductUpdate, parseStockMovement, parseQuantity,
  quantityMilli, decimalMilli, parseProductQuery, parseStockPolicy } from '../src/validators/produtoValidator.js';

const product = {
  name: 'Água', categoryId: '52b0ab80-22e7-4823-aaf4-c8a730e7beaa',
  unit: 'UN', salePrice: '3.50', minimumStock: '5', initialStock: '0',
  operationKey: 'produto-teste-01',
};
test('estoque: quantidade decimal exata inclusive fracionada e zero explícito', () => {
  assert.equal(parseQuantity('0.001'), '0.001');
  assert.equal(parseQuantity('0002.5'), '2.500');
  assert.equal(quantityMilli('-0.001'), -1n);
  assert.equal(decimalMilli(-2501n), '-2.501');
  assert.equal(parseQuantity('0', { allowZero: true }), '0.000');
  for (const input of ['0','-1','1.0001','1e3','1,00',1,null,'1000000000000000']) {
    assert.throws(() => parseQuantity(input));
  }
});
test('produto: preço e estoque não usam ponto flutuante e campos de autoridade são recusados', () => {
  const output = parseProductCreate(product);
  assert.equal(output.salePrice, '3.50');
  assert.equal(output.minimumStock, '5.000');
  assert.equal(output.initialStock, '0.000');
  for (const input of [{arenaId: product.categoryId}, {stockQuantity:'40'}, {salePrice:3.5}, {minimumStock:'-1'}, {initialStock:'-1'}]) {
    assert.throws(() => parseProductCreate({...product,...input}));
  }
});
test('estoque: ajuste recebe saldo físico contado, saídas recebem quantidade positiva', () => {
  assert.equal(parseStockMovement({ kind:'ADJUSTMENT', quantity:'0', operationKey:'ajuste-1234' }).quantity, '0.000');
  assert.equal(parseStockMovement({ kind:'EXIT', quantity:'4.5', operationKey:'saida-12345' }).quantity, '4.500');
  for (const data of [{kind:'INITIAL', quantity:'1'}, {kind:'EXIT',quantity:'-1'}, {kind:'ENTRY',quantity:'0'}, {kind:'EXIT',quantity:'1',actorId:product.categoryId}]) {
    assert.throws(() => parseStockMovement({...data,operationKey:'teste-12345'}));
  }
});
test('produto: edição exige versão e não permite mudar estoque pelo cadastro', () => {
  const {initialStock, operationKey, ...data} = product;
  assert.throws(() => parseProductUpdate({...data,active:true}));
  assert.equal(parseProductUpdate({...data,active:true,expectedUpdatedAt:'2026-12-21T15:00:00.000Z'}).active,true);
  assert.throws(() => parseProductUpdate({...data,active:true,expectedUpdatedAt:'2026-12-21T15:00:00.000Z',stockQuantity:'1'}));
});
test('estoque: filtros estritos, política booleana configurável', () => {
  assert.equal(parseProductQuery({stock:'NEGATIVE',page:'2'}).page,2);
  assert.throws(() => parseProductQuery({stock:'OTHER'}));
  assert.throws(() => parseProductQuery({arenaId:product.categoryId}));
  assert.deepEqual(parseStockPolicy({allowNegativeStock:true}), {allowNegativeStock:true});
  assert.throws(() => parseStockPolicy({allowNegativeStock:'true'}));
});
