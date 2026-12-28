import assert from 'node:assert/strict';
import test from 'node:test';

import { createMemoryRepository } from '../../src/infra/memory-repository.mjs';

const a = { sku: 'a', name: 'A', quantity: 1 };
const b = { sku: 'b', name: 'B', quantity: 2 };

test('saves, finds, lists and removes in insertion order', () => {
  const repo = createMemoryRepository();
  assert.equal(repo.get('a'), null);
  repo.save(a);
  repo.save(b);
  repo.save({ ...a, quantity: 9 });
  assert.equal(repo.has('a'), true);
  assert.deepEqual(repo.list(), [{ ...a, quantity: 9 }, b]);
  assert.equal(repo.remove('a'), true);
  assert.equal(repo.remove('a'), false);
  assert.equal(repo.has('a'), false);
  assert.deepEqual(repo.list(), [b]);
});

test('never shares references', () => {
  const repo = createMemoryRepository();
  const input = { ...a };
  repo.save(input);
  input.quantity = 100;
  repo.get('a').quantity = 200;
  repo.list()[0].quantity = 300;
  assert.deepEqual(repo.get('a'), a);
});

test('two repositories are independent', () => {
  createMemoryRepository().save(a);
  assert.deepEqual(createMemoryRepository().list(), []);
});
