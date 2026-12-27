---
id: "<NNN-short-slug>"
track: "bugfix"
services: ["<service-id>"]
touches:
  - "services/<service-id>/src/<file>"
supersedes: []
status: "ready"
---

# Bugfix: <short title>

## Observed

State the exact input or state and the wrong behaviour observed today.

## Expected

WHEN <trigger>, THE <service-id> service SHALL <verifiable expected outcome>.

## Must Stay True

- Existing invariant `<SVC>-INV-01` continues to hold without modification.

## Regression Test

- `services/<service-id>/tests/specs/<NNN-short-slug>.test.ts` (must fail on an assertion before `src/` changes).
- Add a negative guardrail test on its own line only if needed; its exemption rules are in SPECIFICATION.md §4.1.
