import assert from 'node:assert/strict';
import test from 'node:test';

import { createItem, DuplicateError, NotFoundError, ValidationError } from '../../src/domain/item.mjs';
import { createMemoryRepository } from '../../src/infra/memory-repository.mjs';
import { createNewItem } from '../../src/application/create-item.mjs';
import { updateItem } from '../../src/application/update-item.mjs';

const bolt = { sku: 'a', name: 'Bolt', quantity: 1 };
function seeded() {
  const repo = createMemoryRepository();
  createNewItem(repo, bolt);
  return repo;
}

test('changes name and quantity', () => {
  const repo = seeded();
  assert.deepEqual(updateItem(repo, 'a', { quantity: 7 }), { ...bolt, quantity: 7 });
  assert.deepEqual(updateItem(repo, 'a', { name: 'Nut' }), { sku: 'a', name: 'Nut', quantity: 7 });
  assert.deepEqual(repo.list(), [{ sku: 'a', name: 'Nut', quantity: 7 }]);
});

test('rejects a bad patch and leaves the item unchanged', () => {
  const repo = seeded();
  for (const patch of [undefined, null, 'x', {}, { sku: 'b' }, { other: 1 }, { name: ' ' }, { quantity: -1 },
    { name: 'ok', quantity: 1.5 }]) {
    assert.throws(() => updateItem(repo, 'a', patch), ValidationError, JSON.stringify(patch));
  }
  assert.deepEqual(repo.list(), [bolt]);
});

test('checks the sku before the patch', () => {
  assert.throws(() => updateItem(seeded(), 'zzz', {}), NotFoundError);
});
