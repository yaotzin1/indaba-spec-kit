import { NotFoundError } from '../domain/errors.mjs';
import { normalizeSku } from '../domain/item.mjs';

export function getItem({ repo }, sku) {
  const key = normalizeSku(sku);
  const item = repo.get(key);
  if (!item) throw new NotFoundError(`item ${key} not found`);
  return item;
}

export function listItems({ repo }) {
  return repo.list();
}
