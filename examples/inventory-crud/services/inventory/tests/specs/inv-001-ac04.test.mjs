import assert from 'node:assert/strict';
import test from 'node:test';

import { createItem, DuplicateError, NotFoundError, ValidationError } from '../../src/domain/item.mjs';
import { createMemoryRepository } from '../../src/infra/memory-repository.mjs';
import { createNewItem } from '../../src/application/create-item.mjs';
import { getItem, listItems } from '../../src/application/read-items.mjs';

const bolt = { sku: 'a', name: 'Bolt', quantity: 1 };
function seeded() {
  const repo = createMemoryRepository();
  createNewItem(repo, bolt);
  return repo;
}

test('reads one item and all items', () => {
  const repo = seeded();
  assert.deepEqual(getItem(repo, 'a'), bolt);
  assert.deepEqual(listItems(repo), [bolt]);
  assert.deepEqual(listItems(createMemoryRepository()), []);
});

test('rejects an unknown sku', () => {
  assert.throws(() => getItem(seeded(), 'zzz'), NotFoundError);
});
