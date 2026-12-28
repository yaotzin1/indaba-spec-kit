import assert from 'node:assert/strict';
import test from 'node:test';

import { createAuditLog } from '../../src/infra/audit-log.mjs';
import { createMemoryRepository } from '../../src/infra/memory-repository.mjs';
import { handle } from '../../src/application/handle.mjs';

test('requests map to statuses', () => {
  const deps = { repo: createMemoryRepository(), audit: createAuditLog(), now: () => 0 };
  const input = { sku: 'a', name: 'n', quantity: 1 };
  assert.equal(handle(deps, { action: 'create', input }).status, 201);
  assert.deepEqual(handle(deps, { action: 'create', input }), { status: 409, body: { error: 'DUPLICATE' } });
  assert.equal(handle(deps, { action: 'get', sku: 'a' }).status, 200);
  assert.equal(handle(deps, { action: 'list' }).body.length, 1);
  assert.equal(handle(deps, { action: 'update', sku: 'a', patch: { quantity: -1 } }).status, 400);
  assert.deepEqual(handle(deps, { action: 'delete', sku: 'a' }), { status: 204, body: null });
  assert.equal(handle(deps, { action: 'get', sku: 'a' }).status, 404);
  assert.deepEqual(handle(deps, { action: 'toString' }), { status: 400, body: { error: 'UNKNOWN_ACTION' } });
  assert.deepEqual(handle(deps, null), { status: 400, body: { error: 'UNKNOWN_ACTION' } });
});
