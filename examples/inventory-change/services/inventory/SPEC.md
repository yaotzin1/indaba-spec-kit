# Service Capability Ledger: inventory

> Service: `inventory` (`services/inventory`)
> Summary: Owns inventory items, their audit trail and a small request handler over them.

## Invariants

- **INV-INV-01** [`src/application/**`] (`tests/specs/base-03-use-cases.test.mjs`): WHEN a use case changes stored data, THE inventory service SHALL record exactly one audit event, and none when it fails or changes nothing.
- **INV-INV-02** [`src/infra/**`] (`tests/specs/base-02-storage.test.mjs`): WHEN data enters or leaves storage, THE inventory service SHALL copy it so callers never share references.
- **INV-INV-03** [`src/application/**`] (`tests/specs/base-03-use-cases.test.mjs`): WHEN a use case receives a sku, THE inventory service SHALL pass it through `normalizeSku` before using it.
