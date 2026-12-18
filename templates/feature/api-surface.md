# Boundary Contract (`api-surface.md`): <short title>

> **Immutable during implementation.** Two isolated agents coding against this contract without speaking must produce halves that compile and pass integration checks together.

## Semver Classification

`minor` (or `patch` / `major`, with one sentence of reasoning).

## Exported Types, Endpoints, or Events

List exact signatures, request/response payloads, status codes, and defaults.

## Checks

- [ ] Every public input and output shape is explicitly typed with defaults stated.
- [ ] Domain types carry zero infrastructure imports.
