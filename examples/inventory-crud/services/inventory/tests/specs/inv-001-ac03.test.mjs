import assert from 'node:assert/strict';
import test from 'node:test';

import { createItem, DuplicateError, NotFoundError, ValidationError } from '../../src/domain/item.mjs';
import { createMemoryRepository } from '../../src/infra/memory-repository.mjs';
import { createNewItem } from '../../src/application/create-item.mjs';

const bolt = { sku: 'a', name: 'Bolt', quantity: 1 };
function seeded() {
  const repo = createMemoryRepository();
  createNewItem(repo, bolt);
  return repo;
}

test('stores and returns the new item', () => {
  const repo = createMemoryRepository();
  assert.deepEqual(createNewItem(repo, { ...bolt, extra: 1 }), bolt);
  assert.deepEqual(repo.list(), [bolt]);
});

test('rejects a duplicate sku and keeps the first item', () => {
  const repo = seeded();
  assert.throws(() => createNewItem(repo, { ...bolt, name: 'Other' }), DuplicateError);
  assert.deepEqual(repo.list(), [bolt]);
});

test('stores nothing for invalid input', () => {
  const repo = createMemoryRepository();
  assert.throws(() => createNewItem(repo, { ...bolt, quantity: -1 }), ValidationError);
  assert.deepEqual(repo.list(), []);
});
