import assert from 'node:assert/strict';
import test from 'node:test';
import { createAuditLog } from '../../src/infra/audit-log.mjs';
import { createMemoryRepository } from '../../src/infra/memory-repository.mjs';
import { createNewItem } from '../../src/application/create-item.mjs';
import { ConflictError, NotFoundError } from '../../src/domain/errors.mjs';
import { deleteItem } from '../../src/application/delete-item.mjs';
import { getItem } from '../../src/application/read-items.mjs';
import { releaseStock, reserveStock } from '../../src/application/reserve-stock.mjs';

function setup() {
  let time = 1000;
  const deps = { repo: createMemoryRepository(), audit: createAuditLog(), now: () => time };
  createNewItem(deps, { sku: 'ab-1', name: 'Bolt', quantity: 10 });
  return { deps, at: (value) => { time = value; }, types: () => deps.audit.entries().map((e) => e.type) };
}

test('an item with active reservations cannot be deleted', () => {
  const { deps, at, types } = setup();
  reserveStock(deps, { id: 'a', sku: 'ab-1', quantity: 1, ttlMs: 10 });
  assert.throws(() => deleteItem(deps, ' ab-1 '), ConflictError);
  assert.equal(getItem(deps, 'ab-1').quantity, 10);
  at(1010);
  deleteItem(deps, 'ab-1');
  assert.equal(deps.repo.getReservation('a'), null);
  assert.throws(() => deleteItem(deps, 'ab-1'), NotFoundError);
  assert.deepEqual(types(), ['item.created', 'stock.reserved', 'item.deleted']);
});
