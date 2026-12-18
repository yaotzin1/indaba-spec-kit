# Comparing AI Specification Mechanisms (2025–2026)

This document compares **Indaba Spec Kit** against the six established families of AI specification mechanisms and defines the measurement protocol for comparing them on real codebases without unmeasured claims.

---

## 1. Failure Modes of Existing Mechanisms

### A. GitHub Spec Kit (`github/spec-kit`)
- **Strength:** Establishes a clear phase pipeline (`constitution` → `specify` → `clarify` → `plan` → `tasks` → `analyze` → `implement`) with human checkpoints before code is written.
- **Where it struggles at scale:**
  1. **Waterfall token duplication:** Each document paraphrases the one before it, and `implement` loads the constitution, full specification, technical plan, task checklist, and multi-kilobyte `speckit-*` skill instructions into context.
  2. **Frozen spec-first folders:** Numbered directories (`specs/001-...`, `specs/050-...`) accumulate indefinitely without folding surviving invariants into a bounded per-service ledger.
  3. **LLM-driven bookkeeping:** `speckit-analyze` spends model tokens checking cross-reference hygiene that deterministic code checks in milliseconds.
  4. **No regression ratchet:** Under retry pressure, a coding agent can modify or delete an earlier feature's test or fixture to make its test command exit zero.

### B. OpenSpec (Fission AI)
- **Strength:** Separates current capability specs (`openspec/specs/`) from proposed deltas (`ADDED`, `MODIFIED`, `REMOVED` in `openspec/changes/`) and archives deltas after merge, keeping single-repo brownfield token costs low.
- **Where it struggles at scale:**
  1. **Single-repository assumption:** OpenSpec has no multi-service or multi-repository topology manifest and no distinction between internal service code and owned wire contracts (`OpenAPI`, `Protobuf`, `AsyncAPI`, `JSON Schema`).
  2. **Syntax-only validation:** `openspec validate` checks Markdown headers and `GIVEN/WHEN/THEN` blocks without verifying layer-import boundaries, wire-contract backward compatibility, or cryptographic locks on requirement tests.
  3. **Unbounded merged files and parallel drift:** Merged domain specs lack a `< 1 KB` digest index, and concurrent changes or hotfixes can diverge from `specs/` silently.

### C. BMAD-METHOD
- **Strength:** Specialised role agents (Analyst, PM, Architect, Scrum Master, Dev, QA) and sharded story files suit greenfield discovery where exhaustive planning documents are themselves deliverables.
- **Where it struggles at scale:** Multi-agent handoffs pass large PRDs and architecture documents repeatedly; practitioner benchmarks (including Reenbit's 2026 comparison) report roughly 31,667 tokens per run and multi-hour ceremony, making small iterative changes uneconomical.

### D. AWS Kiro
- **Strength:** Uses EARS (`WHEN ... THE SYSTEM SHALL ...`) for testable requirements and provides a lightweight three-part `bugfix` spec (`current`, `expected`, `unchanged`).
- **Where it struggles at scale:** Specifications are coupled to a single proprietary IDE and credit model rather than running headlessly across open CLIs (`claude-code`, `antigravity`, `codex`, `opencode`), local OpenAI-compatible servers, git hooks, or CI pipelines.

### E. Tessl & Anthropic Rattle
- **Strength:** Both recognise that prose specifications drift unless machine-checked invariants constrain code.
- **Where they struggle at scale:** Regenerating production brownfield microservices from Markdown (`spec-as-source`) discards hand-tuned implementation details, whereas Rattle's dependent types and formal proofs require writing freestanding x86-64 code in a research language rather than TypeScript, Go, Python, Rust, C#, or Java.

### F. Agent Memory Banks (Cline Memory Bank, `activeContext.md`)
- **Strength:** Plain Markdown files persist context across stateless sessions.
- **Where they struggle at scale:** Allowing the coding agent to rewrite its own architectural truth files introduces compounding drift, unbounded always-on token growth, and indirect prompt-injection persistence.

---

## 2. Capability Matrix

| Capability | GitHub Spec Kit | OpenSpec | BMAD-METHOD | AWS Kiro | Anthropic Rattle | Indaba Spec Kit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Zero runtime package required** | Needs Python + `uvx` | Needs npm CLI | Prompt pack / CLI | Proprietary IDE | Custom compiler | **Yes** (plain files + Node `.mjs` script) |
| **Track-sized ceremony (`bugfix` vs `feature`)** | Fixed waterfall | Delta-only | Heavy + quick mode | Feature + bugfix | Function proofs | **4 tracks** (`bugfix`, `delta`, `contract`, `feature`) |
| **Active context growth at feature #100** | Grows with folders | Grows with domain file | High per handoff | Grows with subtasks | Local to proof | **Flat** (`<= 1 KB` `DIGEST.md`, `<= 4 KB` packet) |
| **Cryptographic lock on past feature tests** | None | None | None | None | Compiler proofs | **SHA-256 `ratchet.lock.json` + Indaba `frozen`** |
| **Microservice & multi-repo wire contracts** | None | Single-repo focus | Prose architecture | Single workspace | Single binary | **`.isk/topology.yml` + pinned vendor contracts** |
| **Clean/Hexagonal layer import rules** | Prose in constitution | None | Prose architecture | Prose steering | Module types | **Declarative `layers.may_import`** |
| **Zero-token structural validation** | LLM `speckit-analyze` | CLI syntax check | LLM checklists | IDE checks | Compiler (<100ms) | **`check-specs.mjs` (budgets, IDs, hashes, padding)** |

---

## 3. Head-to-Head Benchmark Protocol (No Invented Numbers)

Indaba Spec Kit claims **deterministic enforcement and bounded injected bytes** by construction. Any claim about lower total token cost, fewer retries, or fewer escaped regressions against GitHub Spec Kit or OpenSpec MUST come from a controlled comparison run under these rules:

1. **Identical starting commit and models:** Clone the same two-service repository twice (or three times), pin the exact same runner and model for every role, and run each change at least three times per framework to account for model variance.
2. **Seeded regression traps:** Include at least five locked requirements from earlier iterations whose edge cases overlap the files touched by the new change, measuring whether any run silently alters or breaks an earlier requirement.
3. **Record four metrics per run:**
   - **Injected prompt bytes** (exact UTF-8 bytes of specification and instruction files read or injected);
   - **Provider input/output tokens and cost** where the runner reports them (reporting `unknown` where a CLI reports none, never estimating cost from list prices alone);
   - **Verification retries and debate rounds** required to reach green gates;
   - **Escaped regressions** (locked past requirements broken or weakened in the final diff).
