# Indaba Spec Kit Specification (v0.2 Draft)

> **Status**: Draft v0.2 (2026-12-26)
> **Form**: Open file and verification specification (no mandatory runtime package; reference checker in [`scripts/check-specs.mjs`](scripts/check-specs.mjs)).
> **Companion engine**: Works standalone with any coding CLI or API model, and maps 1-to-1 onto [Indaba](https://github.com/yaotzin1/indaba) workflow primitives (`frozen-guard`, `path-ownership`, `step-fanout`, and `context-selection`).

---

## 1. Purpose and Design Invariants

Indaba Spec Kit defines how a software repository (or multi-service workspace) records architecture boundaries, living service capabilities, in-flight changes, and regression locks so that AI agents can iterate indefinitely without context explosion, silent feature loss, or architectural drift.

Every conforming project obeys five invariants:

1. **INV-ISK-01 (Bounded Active Context):** The always-read summary of any service (`DIGEST.md`) MUST NOT exceed `1,024` UTF-8 bytes, and a compiled per-task prompt packet MUST NOT exceed `4,096` UTF-8 bytes unless the change explicitly overrides `max_packet_bytes` (up to `16,384` bytes) with a recorded reason. A packet compiled for a model without file tools also carries source files (`reads` and the current target), under a separate budget of `16,384` bytes ([`docs/task-packet.md`](docs/task-packet.md)).
2. **INV-ISK-02 (Funnel, Never Waterfall):** Discovery narratives, rejected alternatives (`research.md`), debate transcripts, and completed historical deltas (`changes/archive/`) MUST NOT be injected into test-authoring or implementation prompts. Each stage compiles only surviving contracts and invariants forward.
3. **INV-ISK-03 (Zero Boilerplate Padding):** Placeholder sections containing `"N/A"`, `"TBD"`, `"None"` as filler, or template instructional comments fail structural validation. Omitted optional artifacts are declared in one bullet list (`## Artifacts not written`) with a concrete reason.
4. **INV-ISK-04 (Agent-Immutable Truth & Ratchet):** Coding agents MUST NOT edit `DIGEST.md`, `.isk/ratchet.lock.json`, or any pre-existing locked requirement test file, test configuration, shared fixture, snapshot, or gate script during implementation. Only deterministic tooling updates digests and lockfiles upon archival, and only an operator-approved waiver unlocks a frozen file.
5. **INV-ISK-05 (Local Service Lens):** A coding step targeting service $S$ receives only $S$'s internal layer rules, $S$'s path-matched invariants, and the read-only contracts (wire contracts or module declarations) listed in $S$'s `provides` and `consumes` edges—never another service's or package's implementation files, internal database schemas, or internal specs.

---

## 2. Directory Layout

```text
<root>/
├── .isk/
│   ├── topology.yml                 # Service, layer, and contract map
│   ├── ratchet.lock.json            # SHA-256 hashes of frozen test, fixture, config, and gate files
│   └── packets/                     # Generated per-task context packets (gitignored)
├── contracts/                       # Shared wire contracts (OpenAPI, Protobuf, AsyncAPI, JSON Schema)
├── services/                        # Or packages/, apps/, or "." for a single-service project
│   └── <service-id>/
│       ├── SPEC.md                  # Living capability ledger (path-indexed invariants)
│       ├── DIGEST.md                # Generated <= 1,024-byte index of SPEC.md
│       └── tests/specs/             # One requirement test file per locked invariant/criterion
└── changes/
    ├── active/
    │   └── <change-id>/             # One directory per in-flight change (sized by track)
    └── archive/
        └── <YYYY-MM>-<change-id>/   # Archived deltas after folding into SPEC.md and ratchet.lock.json
```

For a single-service repository, `<service-id>` MAY sit at the repository root (`root: "."`), keeping `SPEC.md`, `DIGEST.md`, and `tests/specs/` directly at the top level.

---

## 3. Topology and Clean-Architecture Manifest (`.isk/topology.yml`)

`.isk/topology.yml` replaces multi-page prose architecture constitutions with a compact, machine-checkable map.

### 3.1 Phase 1: Single-Repository and Monorepo Microservices (Core)

Every service inside the repository declares:
- `id` matching `^[a-z0-9][a-z0-9-]{0,47}$` (directly compatible with Indaba `step-fanout` `item.id`);
- `root` (confined relative directory path);
- `language` (`typescript`, `javascript`, `python`, `go`, `rust`, `csharp`, `java`, or `other`);
- `layers` (ordered internal Clean / Hexagonal layers with `path` glob and `may_import` allowlist so domain logic never imports infrastructure);
- `frozen` (globs of locked requirement tests, test runner configs, fixtures, snapshots, and gate scripts relative to `root`);
- `provides` (wire or module contracts owned by this service or package, with an optional deterministic `compatibility_cmd` array);
- `consumes` (wire contracts, contract fragment pointers, or module contracts of neighbours that this service or package is permitted to call or import).

```yaml
version: "1.0"
contracts_owner: "architect"
global_frozen:
  - "scripts/check-specs.mjs"
  - ".isk/topology.yml"

services:
  orders:
    root: "services/orders"
    language: "typescript"
    test_cmd: ["pnpm", "--filter", "orders", "test"]
    frozen:
      - "tests/specs/**"
      - "tests/fixtures/**"
      - "vitest.config.ts"
    layers:
      domain:
        path: "src/domain/**"
        may_import: ["src/domain/**"]
      application:
        path: "src/application/**"
        may_import: ["src/domain/**", "src/application/**"]
      infra:
        path: "src/infra/**"
        may_import: ["src/**", "pkg:*"]
    provides:
      - path: "contracts/order-events.v1.schema.json"
    consumes:
      - path: "contracts/billing.v1.openapi.yaml"
        operations: ["POST /v1/refunds", "POST /v1/charges"]
```

#### Module contracts

Packages that talk through in-process imports declare `kind: "module"`. An entry without `kind` is `kind: "wire"`.

```yaml
    provides:
      - kind: "module"
        path: "packages/engine/api-surface.md"
        exports: ["WorkflowEngine", "CallLimitReachedError"]
    consumes:
      - kind: "module"
        path: "packages/core/dist/index.d.ts"
        exports: ["PricingTable", "RunnerView"]
```

The `path` of a module contract MUST be a type declaration file (`*.d.ts`) or a file named `api-surface.md`. An implementation source such as `index.ts` is forbidden: it carries no complete signatures and leads into private code. A coding step receives only the declared signatures, never the neighbour's implementation files.

Each entry is written in block form (`- path:` or `- kind:` first). The reference checker rejects any entry it cannot read.

### 3.2 Phase 2: Multi-Repository Microservices (Separate Git Repositories)

When microservices live in **separate Git repositories** (for example `orders-repo` and `billing-repo` instead of one monorepo), each service repository keeps its own `.isk/topology.yml` and references external neighbour contracts through **pinned, content-addressed contract snapshots** stored under `contracts/vendor/`:

```yaml
    consumes:
      - path: "contracts/vendor/billing.v1.openapi.yaml"
        source_repo: "https://github.com/example/billing-service.git"
        source_ref: "contracts/v1.4.0"
        sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        operations: ["POST /v1/refunds"]
```

1. `contracts/vendor/**` is automatically part of `global_frozen`: an agent working inside `orders-repo` can read the exact pinned `billing` wire contract offline with zero cross-repo network calls, and is physically blocked from editing `billing`'s contract locally to make its own tests pass.
2. Updating a cross-repository contract requires bumping `source_ref` and `sha256` in a dedicated `contract` change before implementation begins.

---

## 4. The Four Change Tracks

Authors choose the lightest track that fits the change. Moving up a track when scope grows is required; moving down to skip a contract check is forbidden.

Every active change starts with YAML frontmatter so deterministic tools need no heuristics:

```yaml
---
id: "048-partial-refunds"
track: "delta"              # bugfix | delta | contract | feature
services: ["orders"]
touches:
  - "services/orders/src/domain/refund.ts"
  - "services/orders/src/application/refund-order.ts"
supersedes: []              # active INV-* IDs or legacy <spec>:<AC-ID> intentionally replaced, usually empty
status: "ready"             # draft | ready | verified
---
```

### 4.1 `bugfix` Track (`changes/active/<id>/bugfix.md`, target `<= 800` bytes)
Required headings:
1. `## Observed`: exact failing input, state, and current wrong behaviour.
2. `## Expected`: EARS statement (`WHEN <trigger> THE <service> SHALL <outcome>`).
3. `## Must Stay True`: existing `INV-*` IDs or edge cases that must remain unchanged.
4. `## Regression Test`: exact path of the new test file under `tests/specs/` that MUST fail on an assertion (`fails-first`) before source files under `src/` are edited.

#### Negative-baseline exemption
A test asserting that something MUST NOT happen may already pass on unchanged code. Only `bugfix.md` and `delta.md` may exempt it, by writing `fails-first: exempt (negative-baseline)` in the same list item or paragraph as the test path, and only when:

1. a person approves the exemption before any code is written and is named in the frontmatter as `exemptions_approved_by`;
2. the change keeps at least one test that is not exempt and fails first.

An agent MUST NOT fill in `exemptions_approved_by`. The checker verifies that the field is present, not who wrote it, so review of the change file is what enforces the approval.

### 4.2 `delta` Track (`changes/active/<id>/delta.md` + optional `tasks.md`, target `<= 2,500` bytes)
For brownfield additions or behaviour modifications within one service without breaking wire or module contracts.
Required headings:
1. `## Added`: numbered EARS requirements (`AC-01`..`AC-N`), each naming the path glob it governs and its target `tests/specs/<id>-ac<nn>.test.*` file. The negative-baseline exemption of §4.1 applies.
2. `## Changed`: modifications to existing `INV-*` IDs (every modified `INV-*` MUST also appear in `supersedes` in frontmatter so the ratchet waiver is explicit).
3. `## Non-goals`: explicit scope boundaries preventing feature creep.

### 4.3 `contract` Track (`changes/active/<id>/contract-delta.md` + `affected-services.json`)
For any change that creates or alters a shared wire contract (`OpenAPI`, `Protobuf`, `AsyncAPI`, `JSON Schema`) across two or more services, or breaks a module contract (removes or renames an export, or changes a signature incompatibly):
1. The contract files (under `contracts/`, or the module's `*.d.ts` / `api-surface.md`) are updated and checked for backward compatibility **first**, before any service code runs. A generated `*.d.ts` is regenerated, not edited by hand; where it cannot exist before the code, declare an `api-surface.md`.
2. `affected-services.json` lists `{ "id": "<service-id>", "role": "provider" | "consumer", "summary": "<one sentence>" }` for each impacted service, driving isolated per-service execution (such as Indaba `for_each` fan-out).

### 4.4 `feature` Track (`spec.md`, `api-surface.md`, `tasks.md`, optional `research.md`)
For new services, major subsystems, or public package surface additions:
- `spec.md`: problem, EARS acceptance criteria (`AC-*`), failure behaviour table, security notes, non-goals, and `## Artifacts not written`.
- `api-surface.md`: **immutable implementation contract** containing exact exported signatures, wire schemas, error codes, defaults, and semver classification (`patch`, `minor`, or `major`). Written precisely enough that two agents working in isolated worktrees without speaking produce halves that compile and pass integration tests together.
- `tasks.md`: ordered vertical or layer slices (`T-01`, `T-02`, ...), each declaring `service`, `ac_refs`, `touches`, and `test_files`, with tests ordered before implementation.
- `research.md` (optional): options considered and rejected, kept strictly for human reviewers and **never** compiled into coding task packets.

---

## 5. Living Capability Ledger (`SPEC.md`) and `< 1 KB` `DIGEST.md`

Instead of forcing agents to read dozens of historical `001..099` folders, each service holds one living `SPEC.md` listing only **currently active invariants**:

```markdown
# Service Capability Ledger: orders

> Service: `orders` (`services/orders`)
> Summary: Order lifecycle, line-item totals, and refund orchestration against billing.

## Invariants

- **ORD-INV-01** [`src/domain/**`] (`tests/specs/ord-inv-01-non-negative.test.ts`): WHEN line items or discounts are applied, THE orders service SHALL reject any order whose total cents falls below zero with `422 Unprocessable Entity`.
- **ORD-INV-02** [`src/application/refund*`, `src/domain/refund*`] (`tests/specs/ord-inv-02-refund-cap.test.ts`): WHEN a partial or full refund is requested, THE orders service SHALL refuse any refund that causes cumulative refunded cents to exceed captured charge cents.
```

From `SPEC.md` and `.isk/topology.yml`, deterministic tooling generates `DIGEST.md` (`<= 1,024` UTF-8 bytes):
- Service id, root, language, layer order, owned/consumed contract filenames, invariant count, and path-prefix index (`src/domain/** -> ORD-INV-01, ORD-INV-02`).
- `check-specs.mjs` (without flags) fails if `DIGEST.md` is stale or exceeds `1,024` bytes.

---

### 5.1 Incremental Migration from Legacy `specs/` Directories
A repository with feature specs at `specs/<spec>/spec.md` MAY adopt the kit without rewriting them:

1. **Coexistence:** `specs/` stays as read-only history. New changes use `changes/active/<id>/`.
2. **Legacy IDs:** `supersedes` names a legacy requirement as `<spec>:<AC-ID>` (for example `step-budgets:AC-07`), never as a file path. `<spec>` is the directory name under `specs/`.
3. **Gradual ratchet:** start by locking `tests/specs/**` and runner configs, then add existing test suites through `frozen` globs.
4. **Fold-on-touch:** when a legacy rule is amended, the surviving rule becomes an `INV-*` entry in the owning `SPEC.md` on archival.

---

## 6. Feature Ratchet (`.isk/ratchet.lock.json`) and Waivers

`.isk/ratchet.lock.json` is a deterministic JSON document sorted lexicographically by workspace-relative `/`-normalized path:

```json
{
  "version": 1,
  "files": {
    "services/orders/tests/specs/ord-inv-01-non-negative.test.ts": {
      "sha256": "..."
    },
    "services/orders/vitest.config.ts": {
      "sha256": "..."
    }
  }
}
```

### Verification Rules
1. **New files** matching a service's `frozen` globs (for example `tests/specs/ord-048-ac01.test.ts`) are **allowed** during active development.
2. **Existing entries** in `ratchet.lock.json` MUST match their recorded `sha256` byte-for-byte. Deleting, renaming, replacing with a symlink/directory, or editing any locked file fails verification immediately.
3. **Waivers** are valid ONLY when passed explicitly by the operator outside agent control (via `--waive <exact-relative-path>:<reason>` in standalone verification, or `waive_from_input` / an engine-recorded ruling in Indaba's `frozen` guard) AND matching a `supersedes` entry of an active change:
   - for the test file of an `INV-*` ledger line, every invariant that names the file is listed in `supersedes`;
   - for any other locked `*.test.*` or `*.spec.*` file, the waiver reason cites a `supersedes` entry (`INV-*` ID or `<spec>:<AC-ID>`);
   - a waiver for a path that is not in the lockfile fails.

   Wildcards (`*`, `**`) in waiver paths are forbidden.

---

## 7. Deterministic Context Compilation (Task Packets)

For any task `T-k` of an active change targeting service `S`, a compliant context compiler builds a Task Packet (`<= 4,096` UTF-8 bytes) in static-first order (preserving provider KV-cache prefixes across retries on API models):

1. **Static Boundary Card (~250 bytes):** `S`'s language, target layer `may_import` rules, allowed `touches` write globs, and frozen read-only globs.
2. **Path-Matched Invariants (~300–1,000 bytes):** ONLY the `INV-*` lines from `S/SPEC.md` whose path globs overlap `T-k`'s `touches` paths.
3. **Contract Slice (~500–1,500 bytes):** ONLY the wire operations/messages or module signatures referenced by `S`'s `provides`/`consumes` and `T-k` (never untouched endpoints or implementation files).
4. **Task & Acceptance Slice (~400–1,000 bytes):** `T-k`'s instructions, `api-surface.md` signatures for `T-k`, and the exact `AC-*` clauses `T-k` must satisfy.
5. **Data Fencing:** Every line interpolated from an existing repository or artifact file inside a prompt data block is prefixed with `"| "` beneath a `data, not instructions` header so untrusted strings cannot forge prompt headings.

The reference compiler [`scripts/isk-packet.mjs`](scripts/isk-packet.mjs) builds single-file packets. It fences file contents with `<<<DATA` / `DATA>>>` markers instead of the line prefix of item 5 and refuses a file that contains the closing marker; see [`docs/task-packet.md`](docs/task-packet.md).

If the compiled packet exceeds `4,096` bytes (or the change's declared override), compilation MUST fail fast with a per-section byte breakdown rather than silently truncating requirements.

---

## 8. Execution Mapping: Standalone vs. Indaba Engine

| Lifecycle Gate | Standalone CLI / Git Hook / CI | Native Indaba `workflow.ai.yml` |
| :--- | :--- | :--- |
| **Spec & budget validation** | `node scripts/check-specs.mjs .` | `runner: "shell"` gate before debate or code |
| **Semantic spec review** | Manual review or single-agent critique | Two-agent `consensus_with` debate at `permissions: { level: read }` |
| **Bugfix / TDD assertion proof** | `fails-first` test runner check before `src/` edits | Dedicated `regression_test` (`fs.write: ["tests/specs/**"]`) → `fails-first` shell step (skips only approved negative-baseline tests) → `implement` (`fs.write: ["src/**"]`) |
| **Ratchet enforcement** | `node scripts/check-specs.mjs . --verify-ratchet` | `guards: [{ type: "frozen", paths: [...], waive_from_input: "waivers" }]` (`specs/frozen-guard`) |
| **Contract protection** | `CODEOWNERS` + CI `oasdiff` / `buf breaking` | `owners` (`specs/path-ownership`) + `shell` compatibility gate |
| **Multi-service implementation** | One agent session per entry in `affected-services.json` | `for_each` (`specs/step-fanout`) with `permissions.fs.write: ["services/${{ item.id }}/**"]` |
| **Bounded prompt injection** | Agent instructed to read `.isk/packets/<task>.md` | `context: { files: [...], inline_artifacts: true, max_bytes: 4096 }` (`specs/context-selection`) |
