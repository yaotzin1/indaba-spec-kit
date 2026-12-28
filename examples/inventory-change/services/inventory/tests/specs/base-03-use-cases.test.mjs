import assert from 'node:assert/strict';
import test from 'node:test';

import { createAuditLog } from '../../src/infra/audit-log.mjs';
import { createMemoryRepository } from '../../src/infra/memory-repository.mjs';
import { createNewItem } from '../../src/application/create-item.mjs';
import { DuplicateError, NotFoundError, ValidationError } from '../../src/domain/errors.mjs';
import { getItem, listItems } from '../../src/application/read-items.mjs';
import { updateItem } from '../../src/application/update-item.mjs';
import { deleteItem } from '../../src/application/delete-item.mjs';

function setup() {
  let time = 1000;
  const deps = { repo: createMemoryRepository(), audit: createAuditLog(), now: () => time };
  createNewItem(deps, { sku: 'ab-1', name: 'Bolt', quantity: 10 });
  return { deps, at: (value) => { time = value; }, types: () => deps.audit.entries().map((e) => e.type) };
}

test('create, read, update and delete keep their rules and audit trail', () => {
  const { deps, types } = setup();
  assert.throws(() => createNewItem(deps, { sku: 'AB-1', name: 'x', quantity: 1 }), DuplicateError);
  assert.deepEqual(getItem(deps, ' ab-1 '), { sku: 'AB-1', name: 'Bolt', quantity: 10 });
  assert.equal(listItems(deps).length, 1);
  assert.throws(() => updateItem(deps, 'none', {}), NotFoundError);
  assert.throws(() => updateItem(deps, 'ab-1', { sku: 'z' }), ValidationError);
  updateItem(deps, 'ab-1', { name: 'Bolt', quantity: 10 });
  assert.deepEqual(types(), ['item.created']);
  assert.deepEqual(updateItem(deps, 'ab-1', { quantity: 4 }), { sku: 'AB-1', name: 'Bolt', quantity: 4 });
  deleteItem(deps, 'ab-1');
  assert.throws(() => deleteItem(deps, 'ab-1'), NotFoundError);
  assert.deepEqual(types(), ['item.created', 'item.updated', 'item.deleted']);
});
