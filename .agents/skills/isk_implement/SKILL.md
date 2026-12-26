---
name: isk_implement
description: Use when writing requirement tests or implementation code under Indaba Spec Kit so context stays bounded, clean-architecture layers hold, and locked past features are never broken.
---

# Indaba Spec Kit: Implementation Procedure

1. **Stay inside the local service lens.** Read only the active change (or compiled `< 4 KB` task packet), the touched service's matching `INV-*` lines in `SPEC.md`, and declared `provides`/`consumes` contracts (wire or module declarations). Never read sibling services' source trees or `changes/archive/`.
2. **One file per locked requirement, failing first.** Put each new requirement test in its own file under `tests/specs/<id>.test.*`. On `bugfix` and TDD tasks, prove the new test fails on an assertion before editing `src/`.
3. **Respect the feature ratchet.** Existing files in `.isk/ratchet.lock.json` (`tests/specs/**`, test configs, fixtures, snapshots, and gate scripts) are frozen. Never edit, delete, or rename a locked file, and never write self-waivers. If a locked test blocks a legitimate change, stop and report the exact file path and `INV-*` ID to the operator.
4. **Obey layer imports.** Check `layers` in `.isk/topology.yml` before adding an import; `domain` never imports `infra` or external I/O packages.
5. **Verify deterministically.** Run the service's `test_cmd` and `node scripts/check-specs.mjs . --verify-ratchet` before reporting completion.
