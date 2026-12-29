import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isBirthday,
} from '../src/services/whatsappBirthdayService.js';

import {
  normalizeWhatsAppPhone,
  parseWhatsAppPreference,
  canReceiveWhatsAppBirthday,
} from '../src/validators/whatsappValidator.js';

const date = value => new Date(value + 'T00:00:00Z');

test('Aniversário: compara dia e mês', () => {
  assert.equal(
    isBirthday(date('2000-12-29'), date('2026-12-29')),
    true
  );

  assert.equal(
    isBirthday(date('2000-12-30'), date('2026-12-29')),
    false
  );
});

test('Aniversário: respeita anos bissextos', () => {
  assert.equal(
    isBirthday(date('2000-02-29'), date('2028-02-29')),
    true
  );

  assert.equal(
    isBirthday(date('2000-02-29'), date('2027-02-28')),
    false
  );
});

test('Aniversário: exige autorização específica', () => {
  const client = {
    active: true,
    phone: '83999991234',
  };

  const preference = {
    enabled: true,
    consentStatus: 'GRANTED',
    consentPhone: '+5583999991234',
  };

  assert.equal(
    canReceiveWhatsAppBirthday(client, preference),
    false
  );

  assert.equal(
    canReceiveWhatsAppBirthday(client, {
      ...preference,
      birthdayConsentStatus: 'GRANTED',
      birthdayConsentRecordedAt: new Date(),
    }),
    true
  );
});

test('Aniversário: valida origem e telefone autorizado', () => {
  const input = {
    expectedVersion: 1,
    action: 'BIRTHDAY_GRANT',
    consentPhone: '+5583999991234',
    consentSource: 'Autorização sintética',
  };

  assert.deepEqual(
    parseWhatsAppPreference(input),
    input
  );

  assert.throws(() =>
    parseWhatsAppPreference({
      ...input,
      consentSource: '',
    })
  );
});

test('WhatsApp: não converte DDI estrangeiro em brasileiro', () => {
  assert.equal(
    normalizeWhatsAppPhone('+1 1999999999'),
    null
  );

  assert.equal(
    normalizeWhatsAppPhone('83+999991234'),
    null
  );

  assert.equal(
    normalizeWhatsAppPhone('+55 (83) 99999-1234'),
    '+5583999991234'
  );
});
