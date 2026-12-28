All modules are ES modules under `src/`. All functions are synchronous. Use exactly these named exports.

`domain/item.mjs`
- classes `ValidationError`, `DuplicateError`, `NotFoundError`, each extends `Error`
- `createItem(input)` -> new `{ sku, name, quantity }`, other keys dropped. `input` must be an object; `sku` and `name` strings with a non-space character, kept as given; `quantity` an integer >= 0. Else throw `ValidationError`.

`infra/memory-repository.mjs`
- `createMemoryRepository()` -> `{ has(sku): boolean, get(sku): item | null, list(): item[], save(item): void, remove(sku): boolean }`
- `save` inserts, or replaces the item with the same `sku` and keeps its position. Store and return copies.

`application/create-item.mjs`
- `createNewItem(repo, input)` -> the stored item. Invalid input throws `ValidationError`; existing `sku` throws `DuplicateError`.

`application/read-items.mjs`
- `getItem(repo, sku)` -> item, else throw `NotFoundError`
- `listItems(repo)` -> item[]

`application/update-item.mjs`
- `updateItem(repo, sku, patch)` -> the stored item. Unknown `sku` throws `NotFoundError` (checked first). `patch` must be an object with at least one key, only `name` and `quantity`, valid as above; else throw `ValidationError`.

`application/delete-item.mjs`
- `deleteItem(repo, sku)`; unknown `sku` throws `NotFoundError`

Application modules get `repo` as an argument, do not import `infra`, and take error classes and `createItem` from `../domain/item.mjs`.
