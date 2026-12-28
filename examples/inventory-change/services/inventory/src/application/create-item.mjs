import { DuplicateError } from '../domain/errors.mjs';
import { createItem } from '../domain/item.mjs';

export function createNewItem({ repo, audit }, input) {
  const item = createItem(input);
  if (repo.has(item.sku)) throw new DuplicateError(`item ${item.sku} already exists`);
  repo.save(item);
  audit.record('item.created', item.sku, { quantity: item.quantity });
  return item;
}
