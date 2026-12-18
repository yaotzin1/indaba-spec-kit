# Service Capability Ledger: orders

> Service: `orders` (`services/orders`)
> Summary: Owns order totals, line-item validation, and refund orchestration against the billing wire contract.

## Invariants

- **ORD-INV-01** [`src/domain/**`] (`tests/specs/ord-inv-01-non-negative.test.mjs`): WHEN line items or discounts are applied, THE orders service SHALL reject any order whose total cents falls below zero.
- **ORD-INV-02** [`src/application/refund*`, `src/domain/refund*`] (`tests/specs/ord-inv-02-refund-cap.test.mjs`): WHEN a refund is requested, THE orders service SHALL refuse any refund that makes cumulative refunded cents exceed captured cents.
