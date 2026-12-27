---
name: isk_author
description: Use when authoring or updating an Indaba Spec Kit specification, choosing a change track (bugfix, delta, contract, feature), or updating a service SPEC.md capability ledger.
---

# Indaba Spec Kit: Authoring Procedure

1. **Read only the local digest first.** Open `.isk/topology.yml` and the target service's `DIGEST.md` (`<= 1,024` bytes). Open `SPEC.md` only for invariants matching the paths you plan to touch. Never read `changes/archive/`.
2. **Pick the smallest legal track:**
   - `bugfix`: restores broken behaviour with zero new surface (`bugfix.md` + `fails-first` test).
   - `delta`: adds or modifies behaviour inside one service (`delta.md`).
   - `contract`: modifies a shared wire contract under `contracts/` (`contract-delta.md` + `affected-services.json`, checked before service fan-out).
   - `feature`: adds a new service or major boundary (`spec.md` + `api-surface.md` + `tasks.md`).
3. **Write testable EARS clauses.** Phrase every `AC-*` and `INV-*` as `WHEN <trigger>, THE <service> SHALL <verifiable outcome>`, tagged with `[<path-glob>]` and `(tests/specs/<file>)`.
4. **Never pad.** Never write `"N/A"` or `"TBD"`. List omitted optional files under `## Artifacts not written` with a reason.
5. **Declare supersessions explicitly.** If a change alters an active `INV-*`, list its ID (or a legacy `<spec>:<AC-ID>`) in frontmatter `supersedes: [...]` so a human can approve the ratchet waiver.
   Never fill in `exemptions_approved_by`; ask the operator to approve a `fails-first` exemption before any code.
6. **Validate at zero tokens:** Run `node scripts/check-specs.mjs .` before starting implementation.
