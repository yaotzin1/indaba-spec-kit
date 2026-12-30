# CRUD benchmark: task packets with a model without tools

Status: first round run on 2026-12-28; both arms met the bar (see [Results](#results-first-round-2026-12-28)). It
applies the rules of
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

## Results (first round, 2026-12-28)

Commit `da07791`, Indaba `6ad3b2d`, Claude Code with the `haiku` alias, Node 22.20.0 on Windows.

| 10 runs per arm | A: packet, no tools | B: tools |
| :--- | ---: | ---: |
| Runs passed | 10/10 | 10/10 |
| Runs that needed a retry | 2 | 1 |
| Escaped regressions | 0 | 0 |
| Reply-format failures | not summarised | 0 |
| Reported cost, 10 runs (USD) | 0.049 | 0.310 |
| Average time per run | 35 s | 76 s |

On this task, arm A cost about one sixth as much as arm B and took less than half the time, with the same pass rate.

The numbers come from `results.json` as written by `bench.mjs`; the raw files are not committed. Cost is what Claude
Code reported, and token counts were not recorded. Packets for a first attempt held 2,240 to 2,291 spec bytes and no
code.

Outside the two batches of 10, one trial run and a further arm A batch (3 results when read) all passed. They are not
counted above.

Limits of this round:

- Neither arm failed a run, so the task does not separate them on quality.
- The exact model ID behind `haiku` was not recorded.
- The tests and reference signatures were written by an AI agent, and no review by a person is recorded.
- In arm B the tests were readable. The logs were not checked for whether the agent read them.
- The user-level `~/.claude/CLAUDE.md` did not exist. Other Claude Code settings were not recorded.

## Second fixture: changing existing code

[`examples/inventory-change/`](../examples/inventory-change/) asks the same question of a change to working code: stock
reservations with expiry, in 8 tasks, 6 of which edit an existing file. Each task's test step also runs the 4 regression
test files of the starting code, so breaking existing behaviour fails the task. Bar, arms, retries and records are the
same as above. Results are below.

```bash
node examples/inventory-crud/bench.mjs --fixture inventory-change               # arm A
node examples/inventory-crud/bench.mjs --fixture inventory-change --arm tools   # arm B
```

### Results (2026-12-28)

Claude Code with the `haiku` alias on Windows, fixture as of `f27dcba`.

| 10 runs per arm | A: packet, no tools | B: tools |
| :--- | ---: | ---: |
| Runs passed | 10/10 | 10/10 |
| Runs that needed a retry | 1 | 3 |
| Escaped regressions | 0 | 0 |
| Reported cost, 10 runs (USD) | 0.113 | 0.565 |
| Average time per run | 67 s | 161 s |

Arm A cost about one fifth as much as arm B and was about 2.4 times as fast, with the same pass rate. One earlier trial
of arm A also passed and is not counted.

The limits of the first round apply here too: neither arm failed a run, the exact model ID was not recorded, the tests
in arm B were readable, and no person's review of the spec and tests is recorded. Token counts were not recorded.

## Third benchmark: what links save

[`examples/links-benchmark/`](../examples/links-benchmark/) asks a different question: does naming the files and
earlier specs of a change make a model with tools cheaper, without lowering its pass rate? It replays a real change,
Indaba PR #285 (4 source files in 4 packages), on the commit before it. Results are below.

| Arm | Prompt |
| :--- | :--- |
| `links` | [`task.md`](../examples/links-benchmark/task.md) and [`links.md`](../examples/links-benchmark/links.md) |
| `names` | `task.md` and the file list of `links.md`, without the earlier specs |
| `search` | `task.md` only |

All arms use Claude Code with `Read`, `Glob`, `Grep`, `Edit` and `Write`, and no shell. A run passes when the tests of
PR #285, which the agent never sees, pass and the repository type-checks. Only the agent's changes under
`packages/*/src` are judged. Recorded per run: pass, time, reported cost, tokens, turns, files read, searches, calls
before the first edit, the exact model ID and any path used outside the copy.

```bash
node examples/links-benchmark/bench.mjs --check     # no model: the tests fail without the change and pass with it
node examples/links-benchmark/bench.mjs --runs 1    # one trial of each arm
node examples/links-benchmark/bench.mjs             # 10 runs of each arm
```

Limits, fixed in advance:

- The links are taken from the real change, so they are the best an index could give, not what one would give.
- It is one change in one repository. The repository's own `AGENTS.md` and `CLAUDE.md` are present in both arms.
- The task text was written from the change's spec by an AI agent, and needs a person's review.

The `names` arm was added after the results below, to test what they suggest. It has not been run. A run now covers
all three arms, so compare the arms of one run and not an arm with a number from an earlier day.

### Results (2026-12-29)

Claude Code with the `haiku` alias on Windows, 10 runs per arm.

| Mean per run unless stated | `links` | `search` |
| :--- | ---: | ---: |
| Runs passed (of 10) | 5 | 5 |
| Failed on behaviour tests (of 10) | 3 | 3 |
| Failed on types only (of 10) | 2 | 2 |
| Reported cost (USD) | 0.055 | 0.030 |
| Time | 82 s | 86 s |
| Files read | 9.1 | 7.7 |
| Searches | 4.3 | 9.0 |
| Cache write tokens | 96,400 | 64,800 |
| Cache read tokens | 1,030,000 | 797,000 |
| Output tokens | 18,300 | 18,700 |

Naming the files and specs halved the searching and saved nothing: the pass rate and time were about the same, and cost
was 1.8 times as high. The extra was input, not output. Nine `links` runs read paths containing `specs` and no `search`
run did, which points to the two linked specs as the cause. That was not tested by running the file names alone.

An earlier trial (1 run per arm: `links` passed, `search` failed on types) is not counted. The numbers were copied from
the runner's output; `results.json` is not committed. The model ID it records was not copied here. No person's review of
`task.md` and `links.md` is recorded.

## What a result does not show

Ten runs on one small service say nothing about other languages, multi-service changes or larger code bases, and arm B
is not a comparison with GitHub Spec Kit or OpenSpec.

## Open

- [ ] A person reviews the tests.
- [ ] A change hard enough that some runs fail.
- [ ] Links with file names only, without the earlier specs.
- [ ] The same benchmark with another small model.
