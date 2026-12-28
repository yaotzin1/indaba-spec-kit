import assert from 'node:assert/strict';
import test from 'node:test';
import { createAuditLog } from '../../src/infra/audit-log.mjs';
import { createMemoryRepository } from '../../src/infra/memory-repository.mjs';
import { createNewItem } from '../../src/application/create-item.mjs';
import { NotFoundError } from '../../src/domain/errors.mjs';
import { getAvailability, getItem } from '../../src/application/read-items.mjs';
import { releaseStock, reserveStock } from '../../src/application/reserve-stock.mjs';

function setup() {
  let time = 1000;
  const deps = { repo: createMemoryRepository(), audit: createAuditLog(), now: () => time };
  createNewItem(deps, { sku: 'ab-1', name: 'Bolt', quantity: 10 });
  return { deps, at: (value) => { time = value; }, types: () => deps.audit.entries().map((e) => e.type) };
}

test('availability counts active reservations only', () => {
  const { deps, at } = setup();
  reserveStock(deps, { id: 'a', sku: 'ab-1', quantity: 3, ttlMs: 10 });
  reserveStock(deps, { id: 'b', sku: 'ab-1', quantity: 2, ttlMs: 100 });
  assert.deepEqual(getAvailability(deps, ' ab-1'), { sku: 'AB-1', quantity: 10, reserved: 5, available: 5 });
  at(1010);
  assert.deepEqual(getAvailability(deps, 'ab-1'), { sku: 'AB-1', quantity: 10, reserved: 2, available: 8 });
  assert.deepEqual(getItem(deps, 'ab-1'), { sku: 'AB-1', name: 'Bolt', quantity: 10 });
  assert.throws(() => getAvailability(deps, 'none'), NotFoundError);
});
