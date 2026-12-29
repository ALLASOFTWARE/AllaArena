import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseTemplateSettings,
  templateParameters,
} from '../src/validators/whatsappTemplateValidator.js';

const input = {
  expectedVersion: 0,
  providerName: 'mensalidade_vencimento',
  language: 'pt_BR',
  bodyParameters: ['CLIENT_NAME', 'AMOUNT_DUE', 'DUE_DATE'],
  enabled: false,
};

test('WhatsApp: disponibiliza oito tipos de modelos', () => {
  assert.equal(Object.keys(templateParameters).length, 8);
});

test('WhatsApp: preserva parâmetros e sua ordem', () => {
  assert.deepEqual(
    parseTemplateSettings('MONTHLY_DUE', input),
    input
  );
});

test('WhatsApp: recusa tipo desconhecido', () => {
  assert.throws(
    () => parseTemplateSettings('OUTRO', input),
    /Tipo de mensagem inválido/
  );
});

test('WhatsApp: aniversário não aceita dados financeiros', () => {
  assert.throws(
    () => parseTemplateSettings('BIRTHDAY', input),
    /Parâmetros incompatíveis/
  );
});

test('WhatsApp: valida nome do modelo', () => {
  assert.throws(
    () => parseTemplateSettings('MONTHLY_DUE', {
      ...input,
      providerName: 'Modelo Inválido!',
    }),
    /Nome do modelo inválido/
  );
});

test('WhatsApp: não aceita autoridade do navegador', () => {
  for (const extra of [
    { arenaId: 'outra-arena' },
    { providerApproval: 'APPROVED' },
  ]) {
    assert.throws(
      () => parseTemplateSettings('MONTHLY_DUE', {
        ...input,
        ...extra,
      }),
      /Dados inválidos/
    );
  }
});

test('WhatsApp: situação e versão são estritas', () => {
  assert.throws(
    () => parseTemplateSettings('MONTHLY_DUE', {
      ...input,
      enabled: 'true',
    }),
    /Situação inválida/
  );

  assert.throws(
    () => parseTemplateSettings('MONTHLY_DUE', {
      ...input,
      expectedVersion: -1,
    }),
    /Versão inválida/
  );
});
