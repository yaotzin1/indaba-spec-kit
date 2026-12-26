import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./check-specs.mjs', import.meta.url));
const EXAMPLE = fileURLToPath(new URL('../examples/orders-billing', import.meta.url));

function runChecker(args) {
  try {
    const stdout = execFileSync(process.execPath, [SCRIPT, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      code: err.status ?? 1,
      stdout: String(err.stdout ?? ''),
      stderr: String(err.stderr ?? ''),
    };
  }
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(from, to);
    else fs.copyFileSync(from, to);
  }
}

const DELTA = 'changes/active/048-partial-refunds/delta.md';
const TOPOLOGY = '.isk/topology.yml';
const WIRE = '- path: "contracts/order-events.v1.schema.json"';

function edit(root, rel, from, to) {
  const file = path.join(root, rel);
  const text = fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  assert.ok(text.includes(from), `${rel} lacks ${from}`);
  fs.writeFileSync(file, text.replace(from, to), 'utf8');
}

function withExample(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'isk-test-'));
  try {
    copyDir(EXAMPLE, tmp);
    fn(tmp);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

test('passes on the valid orders-billing two-service example', () => {
  const res = runChecker([EXAMPLE, '--verify-ratchet']);
  assert.equal(res.code, 0, res.stderr);
  assert.match(res.stdout, /indaba-spec-kit ok: 2 service\(s\), 1 active change\(s\)/);
});

test('fails when a locked requirement test is modified, and passes only with an exact-path waiver', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'isk-test-'));
  try {
    copyDir(EXAMPLE, tmp);
    const lockedTest = path.join(tmp, 'services', 'orders', 'tests', 'specs', 'ord-inv-01-non-negative.test.mjs');
    fs.appendFileSync(lockedTest, '\n// weakened by agent\n', 'utf8');

    const failed = runChecker([tmp, '--verify-ratchet']);
    assert.equal(failed.code, 1);
    assert.match(failed.stderr, /ratchet violation: services\/orders\/tests\/specs\/ord-inv-01-non-negative\.test\.mjs \(modified\)/);

    const wildcardRejected = runChecker([
      tmp,
      '--verify-ratchet',
      '--waive',
      'services/orders/tests/specs/*:not allowed',
    ]);
    assert.equal(wildcardRejected.code, 1);
    assert.match(wildcardRejected.stderr, /wildcards and "\.\." are forbidden/);

    const unpaired = runChecker([
      tmp,
      '--verify-ratchet',
      '--waive',
      'services/orders/tests/specs/ord-inv-01-non-negative.test.mjs:no supersedes yet',
    ]);
    assert.equal(unpaired.code, 1);
    assert.match(unpaired.stderr, /no active change supersedes ORD-INV-01/);

    edit(tmp, DELTA, 'supersedes: []', 'supersedes: ["ORD-INV-01"]');
    const waived = runChecker([
      tmp,
      '--verify-ratchet',
      '--waive',
      'services/orders/tests/specs/ord-inv-01-non-negative.test.mjs:ORD-INV-01 superseded by 049',
    ]);
    assert.equal(waived.code, 0, waived.stderr);
    assert.match(waived.stdout, /1 waived/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('allows adding a brand-new requirement test file under tests/specs/ without breaking the ratchet', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'isk-test-'));
  try {
    copyDir(EXAMPLE, tmp);
    const newTest = path.join(tmp, 'services', 'orders', 'tests', 'specs', 'ord-048-ac01.test.mjs');
    fs.writeFileSync(newTest, '// new requirement test\n', 'utf8');

    const res = runChecker([tmp, '--verify-ratchet']);
    assert.equal(res.code, 0, res.stderr);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('rejects boilerplate N/A padding and unresolved [OPEN] markers in active changes', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'isk-test-'));
  try {
    copyDir(EXAMPLE, tmp);
    const delta = path.join(tmp, 'changes', 'active', '048-partial-refunds', 'delta.md');
    fs.appendFileSync(delta, '\n## Extra\n\nN/A\n\nQuestion [OPEN]\n', 'utf8');

    const res = runChecker([tmp, '--verify-ratchet']);
    assert.equal(res.code, 1);
    assert.match(res.stderr, /forbidden boilerplate padding/);
    assert.match(res.stderr, /unresolved marker/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

for (const [name, entry] of [
  ['kind first', '- kind: "module"  # comment\n        path: "packages/a/api-surface.md"\n        exports: ["X"]'],
  ['exports at the key indent', '- kind: "module"\n        path: "packages/a/api-surface.md"\n        exports:\n        - "X"'],
  ['path first, block exports', '- path: "packages/a/index.d.ts"\n        kind: "module"\n        exports:\n          - "X"'],
]) {
  test(`keeps a module contract in DIGEST.md: ${name}`, () => {
    withExample((tmp) => {
      edit(tmp, TOPOLOGY, WIRE, entry);
      const res = runChecker([tmp, '--sync-digests']);
      assert.equal(res.code, 0, res.stderr);
      const digest = fs.readFileSync(path.join(tmp, 'services/orders/DIGEST.md'), 'utf8');
      assert.match(digest, /Provides: `packages\/a\/(api-surface\.md|index\.d\.ts)` \(module\)/);
      assert.doesNotMatch(digest, /`X`/);
    });
  });
}

for (const [name, entry, expected] of [
  ['an index.ts module', '- kind: "module"\n        path: "packages/a/src/index.ts"', /must be a \*\.d\.ts or api-surface\.md/],
  ['an unknown kind', '- kind: "rpc"\n        path: "a.d.ts"', /must be "wire" or "module"/],
  ['an entry without path', '- kind: "module"', /has no "path"/],
  ['an under-indented entry', `${WIRE}\n    - path: "b.json"`, /by six spaces/],
  ['a flow mapping', '- { kind: module, path: a.d.ts }', /unreadable contract entry/],
]) {
  test(`rejects ${name} instead of dropping it`, () => {
    withExample((tmp) => {
      edit(tmp, TOPOLOGY, WIRE, entry);
      const res = runChecker([tmp]);
      assert.equal(res.code, 1);
      assert.match(res.stderr, expected);
    });
  });
}

for (const [name, value, expected] of [
  ['a file path', '["specs/step-budgets/spec.md"]', /invalid supersedes entry/],
  ['an unknown invariant', '["ORD-INV-99"]', /not in any SPEC\.md ledger/],
  ['a missing legacy spec', '["nope:AC-01"]', /does not define AC-01/],
  ['a bad block list', '\n  - "AC-07"', /invalid supersedes entry/],
]) {
  test(`rejects supersedes with ${name}`, () => {
    withExample((tmp) => {
      edit(tmp, DELTA, 'supersedes: []', `supersedes: ${value}`);
      const res = runChecker([tmp]);
      assert.equal(res.code, 1);
      assert.match(res.stderr, expected);
    });
  });
}

test('pairs a legacy test waiver with a <spec>:<AC-ID> supersedes entry', () => {
  withExample((tmp) => {
    const legacy = 'services/orders/test/old.test.mjs';
    fs.mkdirSync(path.join(tmp, 'services/orders/test'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'specs/step-budgets'), { recursive: true });
    fs.writeFileSync(path.join(tmp, legacy), '// old\n');
    fs.writeFileSync(path.join(tmp, 'specs/step-budgets/spec.md'), '- AC-07. Old rule.\n');
    edit(tmp, TOPOLOGY, '- "tests/specs/**"', '- "tests/specs/**"\n      - "test/**"');
    assert.equal(runChecker([tmp, '--update-ratchet']).code, 0);
    fs.appendFileSync(path.join(tmp, legacy), '// amended\n');
    edit(tmp, DELTA, 'supersedes: []', 'supersedes: ["step-budgets:AC-07"]');

    const wrong = runChecker([tmp, '--verify-ratchet', '--waive', `${legacy}:step-budgets:AC-08 changed`]);
    assert.equal(wrong.code, 1);
    assert.match(wrong.stderr, /must cite an entry/);

    const typo = runChecker([tmp, '--verify-ratchet', '--waive', 'services/orders/test/nope.test.mjs:x']);
    assert.match(typo.stderr, /matches no file/);

    const ok = runChecker([tmp, '--verify-ratchet', '--waive', `${legacy}:step-budgets:AC-07 amended`]);
    assert.equal(ok.code, 0, ok.stderr);
  });
});

const EXEMPT = '- `tests/specs/guard.test.mjs` fails-first: exempt (negative-baseline)';
const APPROVED = 'status: "ready"\nexemptions_approved_by: "operator"';

test('accepts an approved exemption beside a non-exempt test', () => {
  withExample((tmp) => {
    edit(tmp, DELTA, 'status: "ready"', APPROVED);
    edit(tmp, DELTA, '## Non-goals', `${EXEMPT}\n\n## Non-goals`);
    const res = runChecker([tmp]);
    assert.equal(res.code, 0, res.stderr);
  });
});

test('rejects an exemption without a human approval', () => {
  withExample((tmp) => {
    edit(tmp, DELTA, '## Non-goals', `${EXEMPT}\n\n## Non-goals`);
    assert.match(runChecker([tmp]).stderr, /needs a person named/);
  });
});

test('rejects a change whose every test is exempt', () => {
  withExample((tmp) => {
    edit(tmp, DELTA, 'status: "ready"', APPROVED);
    edit(tmp, DELTA, 'WHEN a partial', 'fails-first: exempt (negative-baseline) WHEN a partial');
    assert.match(runChecker([tmp]).stderr, /at least one test must not be exempt/);
  });
});

test('rejects an exemption outside bugfix.md and delta.md', () => {
  withExample((tmp) => {
    fs.writeFileSync(path.join(tmp, 'changes/active/048-partial-refunds/tasks.md'), `${EXEMPT}\n`);
    assert.match(runChecker([tmp]).stderr, /only in bugfix\.md or delta\.md/);
  });
});
