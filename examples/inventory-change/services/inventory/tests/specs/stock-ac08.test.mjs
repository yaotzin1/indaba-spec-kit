import assert from 'node:assert/strict';
import test from 'node:test';
import { createAuditLog } from '../../src/infra/audit-log.mjs';
import { createMemoryRepository } from '../../src/infra/memory-repository.mjs';
import { createNewItem } from '../../src/application/create-item.mjs';
import { handle } from '../../src/application/handle.mjs';

function setup() {
  let time = 1000;
  const deps = { repo: createMemoryRepository(), audit: createAuditLog(), now: () => time };
  createNewItem(deps, { sku: 'ab-1', name: 'Bolt', quantity: 10 });
  return { deps, at: (value) => { time = value; }, types: () => deps.audit.entries().map((e) => e.type) };
}

test('reservation actions map to statuses', () => {
  const { deps } = setup();
  const input = { id: 'a', sku: 'ab-1', quantity: 4, ttlMs: 10 };
  assert.equal(handle(deps, { action: 'reserve', input }).status, 201);
  assert.deepEqual(handle(deps, { action: 'reserve', input: { ...input, id: 'b', quantity: 7 } }), { status: 409, body: { error: 'INSUFFICIENT_STOCK' } });
  assert.deepEqual(handle(deps, { action: 'delete', sku: 'ab-1' }), { status: 409, body: { error: 'CONFLICT' } });
  assert.deepEqual(handle(deps, { action: 'availability', sku: 'ab-1' }), { status: 200, body: { sku: 'AB-1', quantity: 10, reserved: 4, available: 6 } });
  assert.deepEqual(handle(deps, { action: 'release', id: 'a' }), { status: 204, body: null });
  assert.equal(handle(deps, { action: 'release', id: 'a' }).status, 404);
});
