# Tasks: <short title>

Order tests before implementation, and domain layers before infrastructure. For `isk-packet`, a task touches exactly one file and lists what it must see in `reads` and `contracts` ([task packet](../../docs/task-packet.md)). Each task compiles into its own `<= 4,096`-byte task packet.

- [ ] **T-01** (`service: <service-id>`, `ac: [AC-01]`, `touches: ["tests/specs/<NNN>-ac01.test.ts"]`): Write the failing requirement test for `AC-01` and verify `fails-first`.
- [ ] **T-02** (`service: <service-id>`, `ac: [AC-01]`, `touches: ["src/domain/<module>.ts"]`, `reads: ["tests/specs/<NNN>-ac01.test.ts"]`): Implement the pure domain rule satisfying `AC-01` and pass `T-01` without touching frozen tests.
