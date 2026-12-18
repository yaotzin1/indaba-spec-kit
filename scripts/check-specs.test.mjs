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
