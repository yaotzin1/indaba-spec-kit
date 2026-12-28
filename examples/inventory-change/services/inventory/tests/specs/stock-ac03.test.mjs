import assert from 'node:assert/strict';
import test from 'node:test';
import { createMemoryRepository } from '../../src/infra/memory-repository.mjs';

test('reservations are copied, listed by sku and removed with their item', () => {
  const repo = createMemoryRepository();
  repo.save({ sku: 'A', name: 'a', quantity: 5 });
  const r = { id: '1', sku: 'A', quantity: 1, expiresAt: 10 };
  repo.saveReservation(r);
  repo.saveReservation({ ...r, id: '2', sku: 'B' });
  r.quantity = 9;
  repo.getReservation('1').quantity = 8;
  repo.listReservations('A')[0].quantity = 7;
  assert.deepEqual(repo.listReservations('A'), [{ id: '1', sku: 'A', quantity: 1, expiresAt: 10 }]);
  assert.equal(repo.getReservation('none'), null);
  repo.remove('A');
  assert.equal(repo.getReservation('1'), null);
  assert.equal(repo.getReservation('2').sku, 'B');
  assert.equal(repo.removeReservation('2'), true);
  assert.equal(repo.removeReservation('2'), false);
});
