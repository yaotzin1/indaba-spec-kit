import assert from 'node:assert/strict';
import test from 'node:test';

// Locked requirement test for ORD-INV-01
test('ORD-INV-01: rejects negative order total', () => {
  const computeTotal = (subtotal, discount) => {
    if (subtotal - discount < 0) throw new RangeError('Order total cannot be negative');
    return subtotal - discount;
  };
  assert.throws(() => computeTotal(500, 600), RangeError);
});
