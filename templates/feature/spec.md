---
id: "<NNN-feature-slug>"
track: "feature"
services: ["<service-id>"]
touches:
  - "services/<service-id>/src/**"
supersedes: []
status: "ready"
---

# Feature Specification: <short title>

## 1. Problem

State what consumers or operators cannot do today in concrete terms.

## 2. Acceptance Criteria (EARS)

- **AC-01** [`src/domain/**`] (`tests/specs/<NNN>-ac01.test.ts`): WHEN <trigger>, THE <service-id> service SHALL <verifiable outcome>.

## 3. Failure Behaviour

| Situation | Expected Behaviour |
| :--- | :--- |
| invalid input | returns `<status/error>` without mutating state |

## 4. Security & Boundaries

State untrusted inputs, path or auth confinement, and layer constraints.

## 5. Non-goals

- State explicitly what is out of scope.

## Artifacts not written

- `research.md`: no new external runtime dependency or competing protocol was evaluated.
