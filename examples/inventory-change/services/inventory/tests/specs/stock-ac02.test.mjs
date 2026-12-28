import assert from 'node:assert/strict';
import test from 'node:test';
import { ValidationError } from '../../src/domain/errors.mjs';
import { createReservation, isActive, reservedQuantity } from '../../src/domain/reservation.mjs';

test('a reservation is built and expires at expiresAt', () => {
  const r = createReservation({ id: 'r1', sku: ' ab-1 ', quantity: 2, ttlMs: 50 }, 100);
  assert.deepEqual(r, { id: 'r1', sku: 'AB-1', quantity: 2, expiresAt: 150 });
  assert.equal(isActive(r, 149), true);
  assert.equal(isActive(r, 150), false);
  assert.equal(reservedQuantity([r, { ...r, id: 'r2', quantity: 3, expiresAt: 100 }], 120), 2);
});

test('invalid reservations are rejected', () => {
  const ok = { id: 'r', sku: 'a', quantity: 1, ttlMs: 1 };
  for (const patch of [{ id: '' }, { id: 5 }, { sku: ' ' }, { quantity: 0 }, { quantity: 1.5 }, { ttlMs: 0 }, { ttlMs: '5' }]) {
    assert.throws(() => createReservation({ ...ok, ...patch }, 0), ValidationError);
  }
});
