import assert from 'node:assert/strict';
import test from 'node:test';

import { createAuditLog } from '../../src/infra/audit-log.mjs';
import { createMemoryRepository } from '../../src/infra/memory-repository.mjs';

test('items are copied in and out and listed by sku', () => {
  const repo = createMemoryRepository();
  const item = { sku: 'B', name: 'b', quantity: 1 };
  repo.save(item);
  repo.save({ sku: 'A', name: 'a', quantity: 2 });
  item.quantity = 99;
  repo.get('B').quantity = 98;
  repo.list()[1].quantity = 97;
  assert.equal(repo.get('B').quantity, 1);
  assert.deepEqual(repo.list().map((i) => i.sku), ['A', 'B']);
  assert.equal(repo.get('none'), null);
  assert.equal(repo.remove('A'), true);
  assert.equal(repo.remove('A'), false);
});

test('audit entries are copies', () => {
  const audit = createAuditLog();
  audit.record('x', 'A', { n: 1 });
  audit.entries()[0].data.n = 2;
  assert.equal(audit.entries()[0].data.n, 1);
});
