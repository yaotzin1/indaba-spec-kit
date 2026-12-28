import { NotFoundError } from '../domain/errors.mjs';
import { normalizeSku } from '../domain/item.mjs';

export function deleteItem({ repo, audit }, sku) {
  const key = normalizeSku(sku);
  if (!repo.remove(key)) throw new NotFoundError(`item ${key} not found`);
  audit.record('item.deleted', key);
}
