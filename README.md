<p align="center">
  <img src="docs/assets/isk-logo.svg" alt="Indaba Spec Kit" width="480">
</p>

# Indaba Spec Kit

**Indaba Spec Kit** is an open, package-free specification standard and reference toolkit for AI-assisted software engineering. It keeps agent context small ($O(1\text{ service})$), prevents AI coding agents from silently erasing earlier features across hundreds of iterations, and enforces clean microservice and layer boundaries across any programming language.

You do not need to install an npm or Python package to adopt Indaba Spec Kit. Every artifact is plain Markdown, YAML, or JSON that travels inside your Git repository, checked by a zero-dependency Node 22 script ([`scripts/check-specs.mjs`](scripts/check-specs.mjs)) and usable with any coding agent (`claude-code`, `antigravity`, `codex`, `cursor`, `opencode`, or API models)—while pairing natively with the [Indaba](https://github.com/yaotzin1/indaba) orchestration engine.

For a model without file tools, [`scripts/isk-packet.mjs`](scripts/isk-packet.mjs) compiles one task into a single-file [task packet](docs/task-packet.md): `node scripts/isk-packet.mjs <change-id> <task-id>`.

---

## Any model, strong or cheap

The kit is not built for a particular model. It aims at work that costs less and is checked, whichever model does it: a
model reads only the rules, contracts and files its task needs, and tests and frozen files judge the result instead of
the model's own report. One model may plan and review while another implements, or a single strong model may do all of
it. Indaba can run such a workflow, and its `write_file` step can hand a compiled task packet to a model that has no
tools. That step needs an Indaba version that includes it.

**First measurements (2026-12-28):** Claude Code with `haiku`, 10 runs per arm, task packets without tools against the
same model with tools:

| Task | Passed, packets / tools | Packet cost | Packet speed |
| :--- | ---: | ---: | ---: |
| [New small CRUD service](docs/benchmark.md#results-first-round-2026-12-28) | 10/10 / 10/10 | about 1/6 | about 2.2x |
| [Change to existing code](docs/benchmark.md#results-2026-12-28) | 10/10 / 10/10 | about 1/5 | about 2.4x |

Cost is what Claude Code reported. Both tasks are small and no run failed in either arm, so this says nothing about
which gives better quality.

## Links instead of searching

A strong model with tools still reads the repository. A change that names what it touches (the files, the rules
(`INV-*`) and the earlier changes they come from) lets the model start there instead of searching. That does not by
itself make it read less or cost less.

- **Today:** a change records its services and the paths it touches, and `supersedes` names what it replaces.
- **Planned, not built yet:** an archive of finished changes and an index that answers, for a file or a rule, which
  changes shaped it. It is to be generated from the archive and git, because a stale link sends a model to the wrong
  place.
- **Measured once (2026-12-29):** on a small change with `haiku`, naming 4 files and 2 earlier specs halved the searches
  but did not raise the pass rate (5/10 both ways), and runs cost about 1.8 times as much. See
  [the numbers and limits](docs/benchmark.md#third-benchmark-what-links-save). Link only what the change needs.

## Why Another Spec Mechanism?

Existing 2025–2026 specification tools each solve one problem while breaking down on large, iterative, or multi-service systems (see [`docs/comparison.md`](docs/comparison.md) for the full analysis):

- **GitHub Spec Kit** duplicates prose across a six-document waterfall (`constitution` → `specify` → `plan` → `tasks` → `implement`), leaves numbered feature folders to rot after first delivery, spends LLM tokens checking IDs (`speckit-analyze`), and cannot stop an agent under retry pressure from weakening old tests.
- **OpenSpec** keeps single-repository deltas lightweight, although it assumes one repository root, provides no microservice wire-contract boundaries or architectural layer checks, and has no cryptographic ratchet linking specifications to immutable regression tests.
- **BMAD-METHOD** burns tens of thousands of tokens per run passing full PRDs and architecture documents across role agents.
- **AWS Kiro** locks specifications inside one proprietary IDE rather than running headlessly across heterogeneous CLIs and CI gates.
- **Tessl and Anthropic Rattle** either regenerate source from Markdown (unworkable for hand-tuned brownfield systems) or require rewriting software in an experimental proof language.
- **Agent Memory Banks** let coding agents rewrite their own "truth" files, accumulating stale context noise and opening indirect prompt-injection vectors.

---

## Four Core Ideas

1. **Funnel Context Down (`< 4 KB` Task Packets, `< 1 KB` Digests):** Discovery notes and rejected alternatives stay on disk for humans. Coding and testing agents receive a compiled packet (`<= 4,096` UTF-8 bytes) holding only the local service boundary card, touched wire-contract operations, path-matched invariants, and one task's acceptance criteria. A packet for a model without file tools also carries source code, under a [separate 16,384-byte budget](docs/task-packet.md#3-budgets-utf-8-bytes-not-estimated-tokens).
2. **Size the Spec to the Change (`bugfix`, `delta`, `contract`, `feature`):** A five-line bug fix writes one 400-byte `bugfix.md` paired with a `fails-first` test gate instead of seven padded Markdown files.
3. **Ratchet Past Features at Zero Prompt Tokens (`.isk/ratchet.lock.json`):** Every shipped requirement maps to its own test file (`tests/specs/<REQ-ID>.test.*`). Existing requirement tests, test runner configs, fixtures, snapshots, and gate scripts are locked by SHA-256 hash: agents may add new test files, while editing or deleting a locked file fails immediately unless an operator explicitly approves a `SUPERSEDES` waiver. Past features cost **zero prompt tokens** until an agent breaks one.
4. **Enforce Microservice & Clean-Architecture Topology (`.isk/topology.yml`):** Services declare internal layers (`domain` → `app` → `infra`), owned paths, and explicit wire contracts (`OpenAPI`, `Protobuf`, `AsyncAPI`, `JSON Schema`), working in a monorepo first and extending cleanly to multi-repository pinned contract snapshots.

---

## Repository Contents

| Path | Purpose |
| :--- | :--- |
| [`SPECIFICATION.md`](SPECIFICATION.md) | The normative Indaba Spec Kit v0.2 specification: layout, byte budgets, topology, tracks, living capability ledgers, ratchet locks, and context compilation rules |
| [`docs/comparison.md`](docs/comparison.md) | Detailed comparison with GitHub Spec Kit, OpenSpec, BMAD-METHOD, AWS Kiro, Tessl, Anthropic Rattle, and Memory Banks, plus the head-to-head benchmark method |
| [`templates/`](templates/) | Copy-ready, zero-padding templates for `topology.yml`, `SPEC.md`, `bugfix.md`, `delta.md`, `contract-delta.md`, and `feature/` |
| [`.agents/skills/`](.agents/skills/) | Compact (`< 1.5 KB`) on-demand agent skills (`isk_author`, `isk_implement`) for Claude Code, Antigravity, Gemini CLI, Codex, and Cursor |
| [`scripts/check-specs.mjs`](scripts/check-specs.mjs) | Zero-dependency Node 22 validator: checks byte budgets, unresolved `[OPEN]` markers, `"N/A"` padding, invariant IDs, `DIGEST.md` freshness, and SHA-256 ratchet locks |
| [`scripts/isk-packet.mjs`](scripts/isk-packet.mjs) | Compiles one task into a single-file task packet for a model without file tools |
| [`docs/task-packet.md`](docs/task-packet.md) | The task packet contract: input, output, byte budgets, refusals, and model reply format |
| [`examples/inventory-crud/`](examples/inventory-crud/) | The CRUD benchmark fixture and its runner ([`docs/benchmark.md`](docs/benchmark.md)) |
| [`examples/inventory-change/`](examples/inventory-change/) | The second benchmark fixture: a change to existing code |
| [`examples/links-benchmark/`](examples/links-benchmark/) | Measures what named files save on a real change to Indaba |
| [`examples/orders-billing/`](examples/orders-billing/) | Complete two-microservice example (`orders` + `billing` + shared OpenAPI contract + active delta + ratchet lock + Indaba `workflow.ai.yml`) |

---

## Quick Start (Zero Installation)

1. Copy [`templates/topology.yml`](templates/topology.yml) to `.isk/topology.yml` in your repository and copy [`scripts/check-specs.mjs`](scripts/check-specs.mjs) into `scripts/`.
2. Create `SPEC.md` in each service (from [`templates/service-SPEC.md`](templates/service-SPEC.md)) and generate its `< 1 KB` `DIGEST.md` and initial `.isk/ratchet.lock.json`:
   ```bash
   node scripts/check-specs.mjs . --sync-digests --update-ratchet
   ```
3. For each new change, pick the smallest track in [`templates/`](templates/) (`bugfix`, `delta`, `contract`, or `feature`) under `changes/active/<id>/`, validate it before calling any model, and verify the ratchet in CI or through an Indaba `frozen` guard:
   ```bash
   node scripts/check-specs.mjs . --verify-ratchet
   ```

Run the validator against the included two-microservice example:

```bash
node scripts/check-specs.mjs examples/orders-billing --verify-ratchet
```

---

## License

MIT. See [`LICENSE`](LICENSE).
