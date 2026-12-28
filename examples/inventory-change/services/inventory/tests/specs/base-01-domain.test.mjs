import assert from 'node:assert/strict';
import test from 'node:test';

import { ValidationError } from '../../src/domain/errors.mjs';
import { createItem, normalizeSku } from '../../src/domain/item.mjs';

test('sku is trimmed and upper-cased, name is trimmed, extra fields are dropped', () => {
  assert.equal(normalizeSku('  ab-1 '), 'AB-1');
  assert.deepEqual(createItem({ sku: 'ab-1', name: ' Bolt ', quantity: 0, extra: 1 }), { sku: 'AB-1', name: 'Bolt', quantity: 0 });
});

test('invalid input is rejected', () => {
  for (const bad of [null, { sku: ' ', name: 'n', quantity: 1 }, { sku: 'a', name: '', quantity: 1 }, { sku: 'a', name: 'n', quantity: -1 }, { sku: 'a', name: 'n', quantity: 1.5 }, { sku: 'a', name: 'n', quantity: 1000001 }]) {
    assert.throws(() => createItem(bad), ValidationError);
  }
});
