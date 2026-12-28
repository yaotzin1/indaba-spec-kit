import assert from 'node:assert/strict';
import test from 'node:test';
import { createAuditLog } from '../../src/infra/audit-log.mjs';
import { createMemoryRepository } from '../../src/infra/memory-repository.mjs';
import { createNewItem } from '../../src/application/create-item.mjs';
import { ConflictError, InsufficientStockError, NotFoundError, ValidationError } from '../../src/domain/errors.mjs';
import { releaseStock, reserveStock } from '../../src/application/reserve-stock.mjs';

function setup() {
  let time = 1000;
  const deps = { repo: createMemoryRepository(), audit: createAuditLog(), now: () => time };
  createNewItem(deps, { sku: 'ab-1', name: 'Bolt', quantity: 10 });
  return { deps, at: (value) => { time = value; }, types: () => deps.audit.entries().map((e) => e.type) };
}

const input = { id: 'r1', sku: 'ab-1', quantity: 6, ttlMs: 100 };

test('reserving is limited by active reservations and is idempotent', () => {
  const { deps, types } = setup();
  const first = reserveStock(deps, input);
  assert.deepEqual(first, { id: 'r1', sku: 'AB-1', quantity: 6, expiresAt: 1100 });
  assert.deepEqual(reserveStock(deps, { ...input, sku: ' AB-1 ', ttlMs: 999 }), first);
  assert.throws(() => reserveStock(deps, { ...input, quantity: 1 }), ConflictError);
  assert.throws(() => reserveStock(deps, { ...input, id: 'r2', quantity: 5 }), InsufficientStockError);
  assert.throws(() => reserveStock(deps, { ...input, id: 'r3', sku: 'none' }), NotFoundError);
  assert.throws(() => reserveStock(deps, { ...input, id: 'r4', quantity: 0 }), ValidationError);
  reserveStock(deps, { ...input, id: 'r2', quantity: 4 });
  assert.deepEqual(types(), ['item.created', 'stock.reserved', 'stock.reserved']);
  assert.deepEqual(deps.audit.entries()[1], { type: 'stock.reserved', sku: 'AB-1', data: { id: 'r1', quantity: 6 } });
});

test('expiry frees stock and the id, and release needs an active reservation', () => {
  const { deps, at, types } = setup();
  reserveStock(deps, input);
  at(1100);
  assert.throws(() => releaseStock(deps, 'r1'), NotFoundError);
  assert.equal(reserveStock(deps, { ...input, quantity: 10 }).expiresAt, 1200);
  releaseStock(deps, 'r1');
  assert.throws(() => releaseStock(deps, 'r1'), NotFoundError);
  assert.deepEqual(types(), ['item.created', 'stock.reserved', 'stock.reserved', 'stock.released']);
});
