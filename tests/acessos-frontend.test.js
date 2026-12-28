import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

import {
  assignableRoles, effectivePermissions, missingMenuPermission, permissionChanges, permissionGroups,
  permissionLabel, personLockReason, roleLockReason,
} from '../frontend/src/utils/permissoes.js';

const everything = Object.keys(permissionLabel);
const role = (kind, permissions) => ({ id: kind, kind, permissions: permissions.map(permission => ({ permission })) });
const owner = { id: 'owner', role: 'OWNER', permissions: everything };
const admin = { id: 'admin', role: 'ADMIN', permissions: ['users.read', 'users.manage', 'clients.read'] };

test('toda permissão conhecida aparece uma única vez nas áreas', () => {
  const grouped = permissionGroups.flatMap(group => group.permissions);
  assert.deepEqual([...grouped].sort(), [...everything].sort());
});

test('toda permissão exigida nas rotas pode ser configurada', () => {
  const used = readdirSync('src/routes').flatMap(file =>
    [...readFileSync(`src/routes/${file}`, 'utf8').matchAll(/permitirPermissao\(\s*'([^']+)'/g)].map(match => match[1]));
  assert.ok(used.length > 10);
  assert.deepEqual(used.filter(permission => !permissionLabel[permission]), []);
});

test('regra individual prevalece sobre o perfil e só mudanças são enviadas', () => {
  const before = effectivePermissions(['clients.read', 'sales.read'], [
    { permission: 'sales.read', allowed: false }, { permission: 'cash.read', allowed: true },
  ]);
  assert.deepEqual([...before].sort(), ['cash.read', 'clients.read']);
  assert.deepEqual(permissionChanges(before, new Set(['clients.read', 'sales.read'])), [
    { permission: 'cash.read', allowed: false }, { permission: 'sales.read', allowed: true },
  ]);
});

test('avisa quando a área fica fora do menu', () => {
  const sales = permissionGroups.find(group => group.menu?.includes('sales.read'));
  assert.equal(missingMenuPermission(sales, new Set(['sales.open'])), true);
  assert.equal(missingMenuPermission(sales, new Set(['sales.open', 'sales.read'])), false);
  assert.equal(missingMenuPermission(sales, new Set()), false);
});

test('perfis e pessoas ficam só para consulta nos casos que o servidor recusa', () => {
  assert.ok(roleLockReason(owner, role('OWNER', everything)));
  assert.equal(roleLockReason(owner, role('ADMIN', ['clients.read'])), '');
  assert.ok(roleLockReason(admin, role('OWNER', [])));
  assert.ok(roleLockReason(admin, role('WAITER', ['sales.read'])));
  assert.equal(roleLockReason(admin, role('WAITER', ['clients.read'])), '');
  assert.ok(personLockReason(owner, { id: 'owner', role: { kind: 'OWNER' } }));
  assert.ok(personLockReason(admin, { id: 'x', role: { kind: 'ADMIN' } }));
  assert.ok(personLockReason(admin, { id: 'x', role: { kind: 'WAITER' } }, ['sales.read']));
  assert.equal(personLockReason(admin, { id: 'x', role: { kind: 'WAITER' } }, ['clients.read']), '');
});

test('só oferece perfis que podem ser atribuídos', () => {
  const roles = [role('WAITER', ['clients.read']), role('ADMIN', []), role('FINANCE', ['cash.read'])];
  assert.deepEqual(assignableRoles(admin, roles).map(item => item.kind), ['WAITER']);
  assert.deepEqual(assignableRoles(owner, roles).map(item => item.kind), ['ADMIN', 'FINANCE', 'WAITER']);
  assert.deepEqual(assignableRoles({ ...owner, role: 'FINANCE' }, roles), []);
});
