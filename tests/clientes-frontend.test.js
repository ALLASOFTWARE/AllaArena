import assert from 'node:assert/strict';
import test from 'node:test';

import {
  clientFormData, clientSearchTerm, clientToForm, formatCpf, formatPhone,
} from '../frontend/src/utils/clientes.js';
import { normalizeCpf, normalizePhone } from '../src/validators/clienteValidator.js';

const form = { name: ' Pessoa Exemplo ', phone: '', cpf: '', birthDate: '', notes: '', creditLimit: '' };

test('telefone e CPF formatados voltam ao mesmo valor no servidor', () => {
  assert.equal(formatPhone('41999990001'), '(41) 99999-0001');
  assert.equal(formatPhone('4133330001'), '(41) 3333-0001');
  assert.equal(formatPhone('5541999990001'), '5541999990001');
  assert.equal(formatPhone(null), '');
  assert.equal(formatCpf('52998224725'), '529.982.247-25');
  assert.equal(normalizePhone(formatPhone('41999990001')), '41999990001');
  assert.equal(normalizeCpf(formatCpf('52998224725')), '52998224725');
});

test('busca aceita pontuação sem alterar nomes', () => {
  assert.equal(clientSearchTerm('(41) 99999-0001'), '41999990001');
  assert.equal(clientSearchTerm('529.982'), '529982');
  assert.equal(clientSearchTerm(' Quadra 2 '), 'Quadra 2');
  assert.equal(clientSearchTerm('Ana-Maria'), 'Ana-Maria');
  assert.equal(clientSearchTerm('-'), '-');
});

test('limite de fiado aceita vírgula e segue em decimal', () => {
  assert.equal(clientFormData({ ...form, creditLimit: '50,5' }).data.creditLimit, '50.50');
  assert.equal(clientFormData(form).data.creditLimit, '');
  assert.equal(clientFormData(form).data.name, 'Pessoa Exemplo');
  assert.equal(clientToForm({ name: 'A', creditLimit: '3000.5' }).creditLimit, '3000,5');
});

test('erros são apontados no campo', () => {
  const { errors } = clientFormData({ ...form, name: ' ', phone: '9999', cpf: '123', creditLimit: '1.000,00' });
  assert.deepEqual(Object.keys(errors), ['name', 'phone', 'cpf', 'creditLimit']);
  assert.deepEqual(clientFormData(form).errors, {});
});
