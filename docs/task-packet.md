# Task packet v1: compiler to single-file writer

The contract between `scripts/isk-packet.mjs` (the compiler) and a runner that asks a model **without tools** for the
new content of exactly one file and writes it.

## 1. Input

`node scripts/isk-packet.mjs <change-id> <task-id> [--root <dir>]` reads one task of
`changes/active/<change-id>/tasks.md`:

```
- [ ] **T-02** (`service: orders`, `ac: [AC-01]`, `touches: ["src/application/refund-order.mjs"]`, `reads: ["tests/specs/a.test.mjs"]`, `contracts: ["contracts/billing.v1.openapi.yaml"]`): Implement AC-01.
```

- `touches`: exactly one path, no globs, relative to the service root. It is the target.
- `reads` (optional): files of the same service to include. Nothing is discovered automatically.
- `contracts` (optional): entries of the service's `provides` or `consumes`, included whole.

The change file (`delta.md`, `spec.md`, `bugfix.md` or `contract-delta.md`) must have `status: "ready"`.

## 2. Output

`.isk/packets/<change-id>-<task-id>.json` and `.md` (the prompt alone).

```json
{
  "version": 1,
  "change": "048-partial-refunds",
  "task": "T-01",
  "target": { "path": "services/orders/src/application/refund-order.mjs", "sha256": null },
  "write_allow": ["services/orders/src/application/refund-order.mjs"],
  "prompt": "...",
  "max_output_bytes": 16384,
  "manifest": {
    "packet_sha256": "...",
    "bytes": { "spec": 0, "code": 0 },
    "included": [{ "source": "services/orders/SPEC.md#ORD-INV-02", "bytes": 0 }],
    "omitted": [{ "source": "services/orders/SPEC.md#ORD-INV-01", "reason": "path_mismatch" }]
  }
}
```

`target.sha256` is `null` for a file that does not exist yet.

`packet_sha256` is `sha256(version \0 max_output_bytes \0 target.path \0 (target.sha256 or "null") \0 prompt)`.

Prompt order: boundary card, matching invariants, contracts, task and acceptance clauses, `reads` sorted by path,
current target, reply format. The same input files give the same bytes (LF line ends, fixed order, no timestamps).

### Data blocks

File contents sit between `<<<DATA <path>` and `DATA>>>` lines, under a note that they are data, not instructions.
Lines are not prefixed, so a small model does not copy prefixes into its reply. A file containing a `DATA>>>` line is
refused. This is weaker than `| ` prefixing; the write is still limited to one path and must pass the guards.

## 3. Budgets (UTF-8 bytes, not estimated tokens)

- `code` (`reads` and the current target): 16384.
- `spec` (the rest of the prompt): 4096, or up to 16384 when the change sets `max_packet_bytes` and `max_packet_reason`.

The two budgets are counted separately. The 4,096-byte limit of INV-ISK-01 applies to `spec`, not to the source code in
`code`, so a whole prompt may be larger than 4 KB and still be within budget.

Exceeding a budget is an error with a per-section breakdown. Nothing is cut.

## 4. The compiler refuses (exit 1, no packet) when

- the target or a read leaves the service root, also through a symlink, or is a symlink;
- the target is in `ratchet.lock.json`, matches `global_frozen`, is under `.isk/`, or is a `DIGEST.md`;
- a read is missing or is not UTF-8 text, or the target is also listed in `reads`;
- a contract is not declared by the service, or an `ac` has no clause in the change;
- `touches` does not have exactly one entry, or a budget is exceeded.

A new test file matching a service's `frozen` glob is allowed: only locked files are immutable. There are no waivers in v1.
A failed compilation removes the earlier packet of the same task.

## 5. Model reply

```
<<<ISK_FILE
full new content of the file
ISK_FILE>>>
```

- The reply starts with the line `<<<ISK_FILE` and ends with the line `ISK_FILE>>>`, optionally followed by one newline.
  The first opening and the last closing marker count, so the content may itself contain them.
- CRLF is read as LF.
- The file content is everything after the newline of the opening line, up to the closing marker, **including the
  newline of the last content line**. So a normal text file ends with one newline, and an intended blank last line stays.
- The reply carries no path.

## 6. The runner writes only when

1. `packet_sha256` matches the packet.
2. The reply parses, was not cut off (`finish_reason` is not `length`) and fits `max_output_bytes`.
3. The target is unchanged: the same `sha256`, or, when it is `null`, the file **still does not exist**.
4. The path passes the confinement and frozen checks again, `lstat` shows no symlink, and it is inside the step's
   `fs.write`. `write_allow` never widens permissions.

The write is atomic: a temporary file in the target's directory, then `rename`. For a new file the runner uses `link`
from the temporary file, which fails if the target appeared meanwhile.

Failures are reported apart, so that a benchmark does not count parser trouble as code quality:
`format_error`, `truncated`, `too_large`, `stale_target`, `path_denied`. Build and test results belong to the guards.

## Not in v1

AST or import analysis, slicing a contract to single operations, patches, several files, rejected-attempt memory,
model escalation.
