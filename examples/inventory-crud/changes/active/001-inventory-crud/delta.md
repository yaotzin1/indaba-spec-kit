---
id: "001-inventory-crud"
track: "delta"
services: ["inventory"]
touches:
  - "services/inventory/src/**"
supersedes: []
status: "ready"
---

# Delta: inventory CRUD

## Added

- **AC-01** [`src/domain/**`] (`tests/specs/inv-001-ac01.test.mjs`): WHEN an item is built from input, THE inventory service SHALL accept only a valid item and return a new object with `sku`, `name` and `quantity`.
- **AC-02** [`src/infra/**`] (`tests/specs/inv-001-ac02.test.mjs`): WHEN items are stored or read, THE inventory service SHALL keep insertion order and never share object references with callers.
- **AC-03** [`src/application/**`] (`tests/specs/inv-001-ac03.test.mjs`): WHEN an item is created, THE inventory service SHALL store a valid item and reject a duplicate `sku`.
- **AC-04** [`src/application/**`] (`tests/specs/inv-001-ac04.test.mjs`): WHEN items are read, THE inventory service SHALL return one item or all items, and reject an unknown `sku`.
- **AC-05** [`src/application/**`] (`tests/specs/inv-001-ac05.test.mjs`): WHEN an item is updated, THE inventory service SHALL change only `name` and `quantity`, and leave the item unchanged if the patch is rejected.
- **AC-06** [`src/application/**`] (`tests/specs/inv-001-ac06.test.mjs`): WHEN an item is deleted, THE inventory service SHALL remove it and reject an unknown `sku`.

## Non-goals

- HTTP, persistence to disk, and concurrency.
