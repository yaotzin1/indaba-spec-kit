---
id: "<NNN-contract-slug>"
track: "contract"
services: ["<provider-service>", "<consumer-service>"]
touches:
  - "contracts/<contract-file>"
supersedes: []
status: "ready"
---

# Contract Change: <short title>

## Contract Change

State the exact endpoints, messages, or schema fields added or versioned in `contracts/<contract-file>` (or which exports change in a module `*.d.ts` / `api-surface.md`), and whether the change is backward-compatible (additive) or requires a version bump.

## Compatibility Check

- Command: `<oasdiff | buf breaking | schema check command>`

## Affected Services (`affected-services.json`)

Write `affected-services.json` next to this file with one entry per service (`id`, `role`, `summary`) so each service runs in an isolated step after the contract lands.
