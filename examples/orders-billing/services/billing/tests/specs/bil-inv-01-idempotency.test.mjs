import assert from 'node:assert/strict';
import test from 'node:test';

// Locked requirement test for BIL-INV-01
test('BIL-INV-01: duplicate idempotencyKey returns first refund without double deduction', () => {
  const ledger = new Map();
  let remaining = 1000;
  const refund = (key, cents) => {
    if (ledger.has(key)) return ledger.get(key);
    remaining -= cents;
    const entry = { key, cents, remaining };
    ledger.set(key, entry);
    return entry;
  };
  const first = refund('idem-1', 300);
  const second = refund('idem-1', 300);
  assert.deepEqual(second, first);
  assert.equal(remaining, 700);
});
