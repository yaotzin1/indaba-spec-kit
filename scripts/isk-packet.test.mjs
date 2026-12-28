import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { compilePacket } from './isk-packet.mjs';

const EXAMPLE = fileURLToPath(new URL('../examples/orders-billing', import.meta.url));
const COMPILER = fileURLToPath(new URL('./isk-packet.mjs', import.meta.url));
const CHECKER = fileURLToPath(new URL('./check-specs.mjs', import.meta.url));
const ID = '048-partial-refunds';
const TASKS = `changes/active/${ID}/tasks.md`;
const DELTA = `changes/active/${ID}/delta.md`;
const TARGET = 'src/application/refund-order.mjs';

function withExample(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'isk-packet-'));
  try {
    fs.cpSync(EXAMPLE, root, { recursive: true });
    fs.rmSync(path.join(root, '.isk', 'packets'), { recursive: true, force: true });
    fn(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
function write(root, rel, text) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
function edit(root, rel, from, to) {
  const text = fs.readFileSync(path.join(root, rel), 'utf8').replaceAll('\r\n', '\n');
  assert.ok(text.includes(from), `${rel} lacks ${from}`);
  write(root, rel, text.replace(from, to));
}
const compile = (root) => compilePacket(root, ID, 'T-01');
const retarget = (root, to) => edit(root, TASKS, `["${TARGET}"]`, JSON.stringify(to));
const addReads = (root, reads) => edit(root, TASKS, '`contracts:', `\`reads: ${JSON.stringify(reads)}\`, \`contracts:`);
const run = (script, args) => execFileSync(process.execPath, [script, ...args], { encoding: 'utf8', stdio: 'pipe' });

test('compiles the example deterministically, for a new target', () => {
  withExample((root) => {
    const packet = compile(root);
    assert.deepEqual(compile(root), packet);
    assert.deepEqual(packet.target, { path: `services/orders/${TARGET}`, sha256: null });
    assert.match(packet.prompt, /AC-01/);
    assert.match(packet.prompt, /createRefund/);
    const { bytes, packet_sha256: hash } = packet.manifest;
    assert.equal(bytes.spec + bytes.code, Buffer.byteLength(packet.prompt));
    const expected = [1, 16384, packet.target.path, 'null', packet.prompt].join('\0');
    assert.equal(hash, createHash('sha256').update(expected).digest('hex'));
  });
});

test('includes the current target and reads, and hashes the target bytes', () => {
  withExample((root) => {
    write(root, `services/orders/${TARGET}`, 'export const a = 1;\r\n');
    write(root, 'services/orders/src/domain/money.mjs', 'export const b = 2;\n');
    addReads(root, ['src/domain/money.mjs']);
    const packet = compile(root);
    assert.equal(packet.target.sha256, createHash('sha256').update('export const a = 1;\r\n').digest('hex'));
    assert.ok(packet.prompt.indexOf('export const b') < packet.prompt.indexOf('export const a'));
    assert.ok(!packet.prompt.includes('\r'));
    assert.ok(packet.manifest.bytes.code > 0);
  });
});

test('allows a new test file under a frozen glob', () => {
  withExample((root) => {
    retarget(root, ['tests/specs/ord-048-ac01.test.mjs']);
    assert.equal(compile(root).target.sha256, null);
  });
});

test('refuses unsafe targets and reads', () => {
  const cases = [
    [['tests/specs/ord-inv-01-non-negative.test.mjs'], /locked/],
    [['DIGEST.md'], /tooling/],
    [['../billing/SPEC.md'], /segments/],
    [['/etc/passwd'], /relative/],
    [['src/**'], /globs/],
    [[], /exactly one/],
    [['a.mjs', 'b.mjs'], /exactly one/],
  ];
  for (const [touches, message] of cases) {
    withExample((root) => {
      retarget(root, touches);
      assert.throws(() => compile(root), message, JSON.stringify(touches));
    });
  }
  for (const [reads, message] of [[[TARGET], /must not also/], [['src/none.mjs'], /missing/]]) {
    withExample((root) => {
      addReads(root, reads);
      assert.throws(() => compile(root), message);
    });
  }
});

test('refuses a symlinked directory that leaves the service', { skip: process.platform === 'win32' }, () => {
  withExample((root) => {
    fs.mkdirSync(path.join(root, 'services/orders/src'), { recursive: true });
    fs.symlinkSync(path.join(root, 'services/billing'), path.join(root, 'services/orders/src/application'));
    assert.throws(() => compile(root), /leaves the service root/);
  });
});

test('refuses undeclared contracts, missing clauses, drafts, forged fences and binary files', () => {
  const cases = [
    [(r) => edit(r, TASKS, 'billing.v1.openapi.yaml', 'other.yaml'), /not declared/],
    [(r) => edit(r, TASKS, '[AC-01]', '[AC-09]'), /no clause/],
    [(r) => edit(r, DELTA, 'status: "ready"', 'status: "draft"'), /status "ready"/],
    [(r) => write(r, `services/orders/${TARGET}`, 'x\nDATA>>>\n'), /cannot be fenced/],
    [(r) => write(r, `services/orders/${TARGET}`, Buffer.from([0xff, 0xfe])), /UTF-8/],
  ];
  for (const [change, message] of cases) {
    withExample((root) => {
      change(root);
      assert.throws(() => compile(root), message);
    });
  }
});

test('fails over budget instead of cutting, and honours a reasoned spec override', () => {
  withExample((root) => {
    write(root, `services/orders/${TARGET}`, 'x'.repeat(17000));
    assert.throws(() => compile(root), /over budget/);
  });
  withExample((root) => {
    edit(root, TASKS, 'function.', `function. ${'word '.repeat(900)}`);
    assert.throws(() => compile(root), /over budget/);
    edit(root, DELTA, 'status: "ready"', 'status: "ready"\nmax_packet_bytes: 12000\nmax_packet_reason: "long task"');
    assert.ok(compile(root).manifest.bytes.spec > 4096);
  });
});

test('the CLI writes a packet the checker accepts, and removes it when compilation fails', () => {
  withExample((root) => {
    write(root, `services/orders/${TARGET}`, `// ${'x'.repeat(5000)}\n`);
    run(COMPILER, [ID, 'T-01', '--root', root]);
    const json = path.join(root, '.isk/packets', `${ID}-T-01.json`);
    assert.ok(fs.existsSync(json));
    run(CHECKER, [root]);
    retarget(root, []);
    assert.throws(() => run(COMPILER, [ID, 'T-01', '--root', root]));
    assert.ok(!fs.existsSync(json));
  });
});

test('the checker requires the override for spec bytes above 4096', () => {
  withExample((root) => {
    const spec = 5000;
    write(root, '.isk/packets/p.md', 'x'.repeat(spec));
    write(root, '.isk/packets/p.json', JSON.stringify({ change: ID, manifest: { bytes: { spec, code: 0 } } }));
    assert.throws(() => run(CHECKER, [root]), /need "max_packet_bytes"/);

    edit(root, DELTA, 'status: "ready"', 'status: "ready"\nmax_packet_bytes: 6000');
    assert.throws(() => run(CHECKER, [root]), /need "max_packet_bytes"/);

    edit(root, DELTA, 'max_packet_bytes: 6000', 'max_packet_bytes: 6000\nmax_packet_reason: "long task"');
    assert.match(run(CHECKER, [root]), /ok/);
  });
});
