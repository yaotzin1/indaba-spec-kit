# Service Capability Ledger: billing

> Service: `billing` (`services/billing`)
> Summary: Owns payment capture state, idempotent refund ledger entries, and `/v1/refunds` wire enforcement.

## Invariants

- **BIL-INV-01** [`src/domain/**`] (`tests/specs/bil-inv-01-idempotency.test.mjs`): WHEN `POST /v1/refunds` receives a duplicate `idempotencyKey` for the same `chargeId`, THE billing service SHALL return the original refund record without deducting balance twice.
