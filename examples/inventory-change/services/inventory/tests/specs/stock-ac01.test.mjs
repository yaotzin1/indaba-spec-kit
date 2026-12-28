import assert from 'node:assert/strict';
import test from 'node:test';
import { ConflictError, DomainError, InsufficientStockError } from '../../src/domain/errors.mjs';

test('new errors carry their codes', () => {
  for (const [Type, code] of [[InsufficientStockError, 'INSUFFICIENT_STOCK'], [ConflictError, 'CONFLICT']]) {
    const error = new Type('why');
    assert.ok(error instanceof DomainError);
    assert.deepEqual([error.code, error.message, error.name], [code, 'why', Type.name]);
  }
});
