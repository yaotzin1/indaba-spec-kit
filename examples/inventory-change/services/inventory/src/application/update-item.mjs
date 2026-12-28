import { NotFoundError, ValidationError } from '../domain/errors.mjs';
import { createItem, normalizeSku } from '../domain/item.mjs';

const PATCHABLE = ['name', 'quantity'];

export function updateItem({ repo, audit }, sku, patch) {
  const key = normalizeSku(sku);
  const current = repo.get(key);
  if (!current) throw new NotFoundError(`item ${key} not found`);
  const fields = patch && typeof patch === 'object' ? Object.keys(patch) : [];
  if (fields.length === 0 || fields.some((field) => !PATCHABLE.includes(field))) {
    throw new ValidationError('patch may change only name and quantity');
  }
  const next = createItem({ ...current, ...patch });
  if (next.name === current.name && next.quantity === current.quantity) return current;
  repo.save(next);
  audit.record('item.updated', key, { quantity: next.quantity });
  return next;
}
