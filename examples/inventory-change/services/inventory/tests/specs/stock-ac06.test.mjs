import assert from 'node:assert/strict';
import test from 'node:test';
import { createAuditLog } from '../../src/infra/audit-log.mjs';
import { createMemoryRepository } from '../../src/infra/memory-repository.mjs';
import { createNewItem } from '../../src/application/create-item.mjs';
import { ConflictError } from '../../src/domain/errors.mjs';
import { getItem } from '../../src/application/read-items.mjs';
import { updateItem } from '../../src/application/update-item.mjs';
import { releaseStock, reserveStock } from '../../src/application/reserve-stock.mjs';

function setup() {
  let time = 1000;
  const deps = { repo: createMemoryRepository(), audit: createAuditLog(), now: () => time };
  createNewItem(deps, { sku: 'ab-1', name: 'Bolt', quantity: 10 });
  return { deps, at: (value) => { time = value; }, types: () => deps.audit.entries().map((e) => e.type) };
}

test('quantity cannot drop below active reservations', () => {
  const { deps, at, types } = setup();
  reserveStock(deps, { id: 'a', sku: 'ab-1', quantity: 4, ttlMs: 10 });
  assert.throws(() => updateItem(deps, 'ab-1', { name: 'New', quantity: 3 }), ConflictError);
  assert.deepEqual(getItem(deps, 'ab-1'), { sku: 'AB-1', name: 'Bolt', quantity: 10 });
  assert.equal(updateItem(deps, 'ab-1', { quantity: 4 }).quantity, 4);
  at(1010);
  assert.equal(updateItem(deps, 'ab-1', { quantity: 0 }).quantity, 0);
  assert.deepEqual(types(), ['item.created', 'stock.reserved', 'item.updated', 'item.updated']);
});
