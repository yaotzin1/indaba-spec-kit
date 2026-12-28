---
id: "002-stock-reservations"
track: "delta"
services: ["inventory"]
touches:
  - "services/inventory/src/**"
supersedes: []
status: "ready"
---

# Delta: stock reservations

## Added

- **AC-01** [`src/domain/**`] (`tests/specs/stock-ac01.test.mjs`): WHEN a reservation cannot be honoured, THE inventory service SHALL signal it with `InsufficientStockError` (`INSUFFICIENT_STOCK`), and a clash with existing state with `ConflictError` (`CONFLICT`).
- **AC-02** [`src/domain/**`] (`tests/specs/stock-ac02.test.mjs`): WHEN a reservation is built, THE inventory service SHALL require a non-empty string `id`, a positive integer `quantity` and a positive integer `ttlMs`, normalise the `sku` (throwing `ValidationError` otherwise), and treat it as active only while the time is before `expiresAt`.
- **AC-03** [`src/infra/**`] (`tests/specs/stock-ac03.test.mjs`): WHEN reservations are stored, THE inventory service SHALL keep them by `id`, list them by `sku`, and drop the reservations of an item when that item is removed.
- **AC-04** [`src/application/**`] (`tests/specs/stock-ac04.test.mjs`): WHEN stock is reserved, THE inventory service SHALL throw `InsufficientStockError` for more than `quantity` minus the active reservations, and `NotFoundError` for an unknown item; a repeat of an active `id` with the same `sku` and `quantity` SHALL return the existing reservation unchanged, and with different ones SHALL throw `ConflictError`. An expired `id` may be used again. Releasing SHALL remove an active reservation and throw `NotFoundError` for a missing or expired one.
- **AC-05** [`src/application/**`] (`tests/specs/stock-ac05.test.mjs`): WHEN availability is requested, THE inventory service SHALL return `sku`, `quantity`, `reserved` (active only) and `available`, and throw `NotFoundError` for an unknown item, while `getItem` and `listItems` keep their current shape.
- **AC-06** [`src/application/**`] (`tests/specs/stock-ac06.test.mjs`): WHEN an update would set `quantity` below the actively reserved amount, THE inventory service SHALL throw `ConflictError` and store nothing.
- **AC-07** [`src/application/**`] (`tests/specs/stock-ac07.test.mjs`): WHEN an item with active reservations is deleted, THE inventory service SHALL throw `ConflictError` and keep the item.
- **AC-08** [`src/application/**`] (`tests/specs/stock-ac08.test.mjs`): WHEN a request is handled, THE inventory service SHALL support `reserve` (201), `release` (204) and `availability` (200), and answer both new error codes with 409.

## Non-goals

- Persistence, concurrency and timers. Expiry is decided when data is read.
