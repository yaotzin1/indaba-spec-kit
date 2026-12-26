---
id: "<NNN-short-slug>"
track: "delta"
services: ["<service-id>"]
touches:
  - "services/<service-id>/src/<module>"
supersedes: []
status: "ready"
---

# Delta: <short title>

## Added

- **AC-01** [`src/<module>/**`] (`tests/specs/<NNN>-ac01.test.ts`): WHEN <trigger>, THE <service-id> service SHALL <verifiable outcome>.

- A negative guardrail criterion may carry an exemption under SPECIFICATION.md §4.1.

## Changed

- List only active `<SVC>-INV-*` entries intentionally modified (every ID named here must also appear in `supersedes` above), or omit this section when nothing existing changes.

## Non-goals

- State explicitly what this delta refuses to change so adjacent code and contracts stay untouched.
