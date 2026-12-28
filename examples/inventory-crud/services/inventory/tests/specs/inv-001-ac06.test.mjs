import assert from 'node:assert/strict';
import test from 'node:test';

import { createItem, DuplicateError, NotFoundError, ValidationError } from '../../src/domain/item.mjs';
import { createMemoryRepository } from '../../src/infra/memory-repository.mjs';
import { createNewItem } from '../../src/application/create-item.mjs';
import { deleteItem } from '../../src/application/delete-item.mjs';

const bolt = { sku: 'a', name: 'Bolt', quantity: 1 };
function seeded() {
  const repo = createMemoryRepository();
  createNewItem(repo, bolt);
  return repo;
}

test('removes the item', () => {
  const repo = seeded();
  deleteItem(repo, 'a');
  assert.deepEqual(repo.list(), []);
});

test('rejects an unknown sku and removes nothing', () => {
  const repo = seeded();
  assert.throws(() => deleteItem(repo, 'zzz'), NotFoundError);
  assert.deepEqual(repo.list(), [bolt]);
});
