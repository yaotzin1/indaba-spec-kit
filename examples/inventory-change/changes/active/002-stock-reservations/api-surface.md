# Signatures

Modules live under `src/`. All functions are synchronous. `deps` is `{ repo, audit, now }`; `now()` returns milliseconds.

- `domain/errors.mjs` adds `InsufficientStockError` and `ConflictError`, both extending `DomainError`.
- `domain/reservation.mjs`: `createReservation({ id, sku, quantity, ttlMs }, now)` returns `{ id, sku, quantity, expiresAt }`; `isActive(reservation, now)`; `reservedQuantity(reservations, now)` sums the active ones.
- `infra/memory-repository.mjs` adds `saveReservation(reservation)`, `getReservation(id)` (or `null`), `listReservations(sku)`, `removeReservation(id)` (boolean).
- `application/reserve-stock.mjs`: `reserveStock(deps, { id, sku, quantity, ttlMs })` returns the reservation; `releaseStock(deps, id)`. Audit types `stock.reserved` and `stock.released`, with data `{ id, quantity }`.
- `application/read-items.mjs` adds `getAvailability(deps, sku)`.
- `application/handle.mjs` requests: `{ action: 'reserve', input }`, `{ action: 'release', id }`, `{ action: 'availability', sku }`.
