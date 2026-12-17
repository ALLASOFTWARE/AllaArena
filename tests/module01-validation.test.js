import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCpf, normalizePhone } from '../src/validators/clienteValidator.js';
import { canAssignPermissions, canAssignRole, hasPermission } from '../src/utils/permissions.js';

test('CPF normalizado e validado; ausência é permitida', () => {
  assert.equal(normalizeCpf('529.982.247-25'), '52998224725');
  assert.equal(normalizeCpf(''), null);
  for (const value of ['111.111.111-11', '529.982.247-24', 'abc52998224725', '12']) assert.throws(() => normalizeCpf(value));
});
test('telefone normalizado e opcional', () => {
  assert.equal(normalizePhone('(11) 98765-4321'), '11987654321');
  assert.equal(normalizePhone(null), null);
  assert.throws(() => normalizePhone('abc'));
});
test('negação individual prevalece e concessão individual complementa perfil', () => {
  assert.equal(hasPermission(['clients.read'], [{permission:'clients.read', allowed:false}], 'clients.read'), false);
  assert.equal(hasPermission([], [{permission:'clients.read', allowed:true}], 'clients.read'), true);
  assert.equal(hasPermission([], [], 'clients.read'), false);
});
test('somente proprietário atribui administrador e não se delega privilégio superior', () => {
  assert.equal(canAssignRole('OWNER', 'ADMIN'), true);
  assert.equal(canAssignRole('ADMIN', 'ADMIN'), false);
  assert.equal(canAssignRole('WAITER', 'ATTENDANT'), false);
  assert.equal(canAssignPermissions(['clients.read'], ['clients.read', 'users.manage']), false);
});

test('sessões e senhas usam valores protegidos e não aceitam token diferente', async () => {
  const { randomToken, tokenHash, tokenMatches, hashPassword, verifyPassword } = await import('../src/utils/security.js');
  const token = randomToken();
  assert.notEqual(tokenHash(token), token);
  assert.equal(tokenMatches(token, tokenHash(token)), true);
  assert.equal(tokenMatches(randomToken(), tokenHash(token)), false);
  const hash = await hashPassword('senha fictícia longa');
  assert.match(hash, /^\$argon2id\$/);
  assert.equal(await verifyPassword(hash, 'senha fictícia longa'), true);
  assert.equal(await verifyPassword(hash, 'senha incorreta'), false);
});
