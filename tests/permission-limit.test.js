import assert from 'node:assert/strict';
import test from 'node:test';

import { permissionLabel } from '../frontend/src/utils/permissoes.js';
import { updateRolePermissions, updateUserPermissions } from '../src/services/userAccessService.js';

const everything = Object.keys(permissionLabel);
const actor = { arenaId: 'a', userId: 'actor' };

function database(saved) {
  const granted = everything.map(permission => ({ permission }));
  const role = { id: 'admin-role', kind: 'ADMIN', permissions: [] };
  const tx = {
    $queryRaw: async () => [],
    user: {
      findUnique: async ({ where }) => (where.arenaId_id.id === 'actor'
        ? { active: true, roleId: 'owner-role', role: { kind: 'OWNER', permissions: granted }, permissions: [] }
        : { active: true, role, permissions: [] }),
      findMany: async () => [],
    },
    role: { findUnique: async () => role },
    rolePermission: { deleteMany: async () => {}, createMany: async ({ data }) => saved.push(...data) },
    userPermission: { upsert: async ({ create }) => saved.push(create) },
    userSession: { updateMany: async () => {} },
    auditEvent: { create: async () => {} },
  };
  return { $transaction: callback => callback(tx) };
}

test('o proprietário pode liberar todas as permissões do sistema de uma vez', async () => {
  const role = [];
  await updateRolePermissions(database(role), actor, 'admin-role', everything);
  assert.equal(role.length, everything.length);

  const person = [];
  await updateUserPermissions(database(person), actor, 'target', everything.map(permission => ({ permission, allowed: true })));
  assert.equal(person.length, everything.length);
});

test('listas abusivas continuam recusadas', async () => {
  const many = Array.from({ length: 201 }, (_, index) => `teste.p${index}`);
  const saved = [];
  await assert.rejects(updateRolePermissions(database(saved), actor, 'admin-role', many), /Dados inválidos/);
  await assert.rejects(updateUserPermissions(database(saved), actor, 'target', many.map(permission => ({ permission, allowed: false }))), /Dados inválidos/);
  assert.equal(saved.length, 0);
});
