---
id: "048-partial-refunds"
track: "delta"
services: ["orders"]
touches:
  - "services/orders/src/application/refund-order.mjs"
supersedes: []
status: "ready"
---

# Delta: Partial line-item refunds in orders

## Added

- **AC-01** [`src/application/refund*`] (`tests/specs/ord-048-ac01-partial-line-refund.test.mjs`): WHEN a partial line-item refund is requested with a positive `amountCents` at or below the remaining captured total, THE orders service SHALL forward `chargeId`, `amountCents`, and a deterministic `idempotencyKey` (`orderId + ":" + refundSeq`) to `POST /v1/refunds`.

## Non-goals

- Changing `contracts/billing.v1.openapi.yaml` or `services/billing/**` (the existing `/v1/refunds` wire contract already supports `amountCents` and `idempotencyKey`).
