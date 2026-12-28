# CRUD benchmark: task packets with a model without tools

Status: fixture ready in [`examples/inventory-crud/`](../examples/inventory-crud/). No benchmark runs yet, so this document reports no results. It applies the rules of
[comparison.md §3](comparison.md#3-head-to-head-benchmark-protocol-no-invented-numbers) to one question.

## Question

Can a model without file tools, given only task packets, build a small CRUD service that passes a fixed test set
with no manual edits?

## Bar

An arm passes when **at least 8 of 10 runs** pass. A run passes only when all of these hold:

1. every test of the fixed set is green;
2. `check-specs.mjs . --verify-ratchet` is green, with no waiver;
3. nobody edited any file, packet or prompt after the run started.

## Fixed before the first run

Commit these, lock the tests and runner config in `.isk/ratchet.lock.json`, and record the commit hash. A change to any
of them starts the benchmark again.

- **Service:** an inventory CRUD in Node 22, `.mjs`, `node:test`, no dependencies, in-memory repository.
- **Tasks:** one target file each, within the budgets of [task-packet.md](task-packet.md).

| Task | Target | Covers |
| :--- | :--- | :--- |
| T-01 | `src/domain/item.mjs` | validation rules |
| T-02 | `src/infra/memory-repository.mjs` | storage |
| T-03 | `src/application/create-item.mjs` | create, duplicate rejected |
| T-04 | `src/application/read-items.mjs` | get one, list, not found |
| T-05 | `src/application/update-item.mjs` | partial update, invalid rejected |
| T-06 | `src/application/delete-item.mjs` | delete, not found |

- **Tests:** reviewed by a person before any run. The implementing model never writes them.
- **Signatures:** fixed in the change's `api-surface.md`, which every packet includes.
- **Model:** Claude Code with `haiku` by default; record the exact model ID. A command-line agent may also load its own
  instruction files (such as a `CLAUDE.md`), so move them aside or record them.
- **Retries:** `max_retries: 2` per task. A failed test retries the packet step, so the packet is compiled again.
- **Indaba:** the commit used. `write_file` must be part of it.

## Running it

With Indaba built from `main` in a folder beside this repository, and `claude` signed in:

```bash
node examples/inventory-crud/bench.mjs --runs 1                 # one trial run
node examples/inventory-crud/bench.mjs                          # arm A, 10 runs
node examples/inventory-crud/bench.mjs --arm tools              # arm B, 10 runs
```

Each run is a fresh copy in its own git repository under `~/isk-bench/`, with `results.json` and one log per run. In arm
B the agent can open the tests, although its goal tells it not to; check the logs for it.

## Arms

| Arm | Implementer | Input | Purpose |
| :--- | :--- | :--- | :--- |
| A | small model, no tools (`write_file`) | task packet | the claim under test |
| B | the same model, with tools | the same change files and repository | what the packet changes |

Both arms use the same starting commit, tasks, tests and retry limit. If B cannot run because the model fails at tool
calls, record that and report A alone.

## Recorded per run

- pass or fail, and the first failing task;
- retries per task;
- injected prompt bytes (`spec` and `code` apart for arm A);
- provider input and output tokens and cost, or `unknown`;
- failures of the reply (`format_error`, `truncated`, `too_large`) counted apart from failing tests;
- escaped regressions: a test that passed after an earlier task and fails at the end.

A run stopped by a provider or network error is repeated and listed as such. No other run is dropped.

## What a result does not show

Ten runs on one small service say nothing about other languages, multi-service changes or larger code bases, and arm B
is not a comparison with GitHub Spec Kit or OpenSpec.

## Open

- [ ] Has a person reviewed the tests?
- [ ] Is arm B needed for the first round?
