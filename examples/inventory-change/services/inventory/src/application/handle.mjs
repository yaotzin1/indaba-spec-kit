import { DomainError } from '../domain/errors.mjs';
import { createNewItem } from './create-item.mjs';
import { deleteItem } from './delete-item.mjs';
import { getItem, listItems } from './read-items.mjs';
import { updateItem } from './update-item.mjs';

const STATUS = { VALIDATION: 400, NOT_FOUND: 404, DUPLICATE: 409 };

const ACTIONS = {
  create: (deps, request) => ({ status: 201, body: createNewItem(deps, request.input) }),
  get: (deps, request) => ({ status: 200, body: getItem(deps, request.sku) }),
  list: (deps) => ({ status: 200, body: listItems(deps) }),
  update: (deps, request) => ({ status: 200, body: updateItem(deps, request.sku, request.patch) }),
  delete: (deps, request) => {
    deleteItem(deps, request.sku);
    return { status: 204, body: null };
  },
};

export function handle(deps, request) {
  const action = request && Object.hasOwn(ACTIONS, request.action) ? ACTIONS[request.action] : null;
  if (!action) return { status: 400, body: { error: 'UNKNOWN_ACTION' } };
  try {
    return action(deps, request);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    return { status: STATUS[error.code] ?? 500, body: { error: error.code } };
  }
}
