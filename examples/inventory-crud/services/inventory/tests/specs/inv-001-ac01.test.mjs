import assert from 'node:assert/strict';
import test from 'node:test';

import { createItem, DuplicateError, NotFoundError, ValidationError } from '../../src/domain/item.mjs';

const valid = { sku: 'A-1', name: 'Bolt', quantity: 5 };

test('returns a new object with only the item fields', () => {
  const input = { ...valid, extra: true };
  const item = createItem(input);
  assert.deepEqual(item, valid);
  assert.notEqual(item, input);
});

test('keeps text as given and allows zero quantity', () => {
  assert.deepEqual(createItem({ sku: ' a ', name: ' b ', quantity: 0 }), { sku: ' a ', name: ' b ', quantity: 0 });
});

test('rejects invalid input', () => {
  const bad = [undefined, null, 'x', 5, {}, { ...valid, sku: '' }, { ...valid, sku: '   ' }, { ...valid, sku: 1 },
    { ...valid, name: '' }, { ...valid, name: 2 }, { ...valid, quantity: -1 }, { ...valid, quantity: 1.5 },
    { ...valid, quantity: '1' }, { ...valid, quantity: NaN }];
  for (const input of bad) assert.throws(() => createItem(input), ValidationError, JSON.stringify(input));
});

test('exports distinct error classes', () => {
  for (const Kind of [ValidationError, DuplicateError, NotFoundError]) assert.ok(new Kind('x') instanceof Error);
  assert.ok(!(new DuplicateError('x') instanceof ValidationError));
  assert.ok(!(new NotFoundError('x') instanceof ValidationError));
});
