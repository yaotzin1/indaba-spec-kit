#!/usr/bin/env node
// Runs the CRUD benchmark (docs/benchmark.md): each run gets a fresh copy of this folder in its own git repository.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const here = path.dirname(fileURLToPath(import.meta.url));
const kit = path.resolve(here, '../..');
const { values: opts } = parseArgs({
  options: {
    arm: { type: 'string', default: 'packet' },
    runs: { type: 'string', default: '10' },
    model: { type: 'string', default: 'haiku' },
    indaba: { type: 'string', default: path.resolve(kit, '../indaba') },
    out: { type: 'string', default: path.join(os.homedir(), 'isk-bench') },
  },
});
const workflows = { packet: 'workflow.ai.yml', tools: 'workflow.tools.ai.yml' };
const runs = Number(opts.runs);
const cli = path.resolve(opts.indaba, 'packages/cli/dist/bin.js');
if (!workflows[opts.arm] || !Number.isInteger(runs) || runs < 1 || !/^[\w.:/-]+$/.test(opts.model)) {
  console.error('Usage: node bench.mjs [--arm packet|tools] [--runs N] [--model ID] [--indaba DIR] [--out DIR]');
  process.exit(2);
}
if (!fs.existsSync(cli)) {
  console.error(`No Indaba CLI at ${cli}. Run "pnpm install && pnpm build" there, or pass --indaba.`);
  process.exit(2);
}

const sh = (command, args, cwd) => spawnSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const commitOf = (dir) => sh('git', ['rev-parse', 'HEAD'], dir).stdout?.trim() || 'unknown';
const tests = [1, 2, 3, 4, 5, 6].map((n) => `services/inventory/tests/specs/inv-001-ac0${n}.test.mjs`);
const root = path.join(path.resolve(opts.out), `${new Date().toISOString().replaceAll(/[:.]/g, '-')}-${opts.arm}`);

const meta = {
  arm: opts.arm,
  model: opts.model,
  indaba: commitOf(opts.indaba),
  specKit: commitOf(kit),
  node: process.version,
  platform: process.platform,
};
const results = [];

for (let n = 1; n <= runs; n += 1) {
  const dir = path.join(root, `run-${String(n).padStart(2, '0')}`);
  fs.cpSync(here, dir, { recursive: true, filter: (source) => path.basename(source) !== 'bench.mjs' });
  fs.cpSync(path.join(kit, 'scripts'), path.join(dir, 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.gitignore'), '**/.isk/packets/\n.indaba/\n');
  const workflow = path.join(dir, workflows[opts.arm]);
  fs.writeFileSync(workflow, fs.readFileSync(workflow, 'utf8').replace('model: "haiku"', `model: "${opts.model}"`));
  for (const args of [['init', '-q'], ['add', '-A'], ['-c', 'user.name=bench', '-c', 'user.email=bench@localhost', 'commit', '-qm', 'start']]) {
    const git = sh('git', args, dir);
    if (git.status !== 0) throw new Error(`git ${args[0]} failed: ${git.stderr ?? git.error}`);
  }

  const started = Date.now();
  const run = sh(process.execPath, [cli, 'run', workflows[opts.arm], '-v'], dir);
  const log = `${run.stdout ?? ''}${run.stderr ?? ''}`;
  fs.writeFileSync(path.join(root, `run-${String(n).padStart(2, '0')}.log`), log);

  // Judged apart from Indaba's own report, with the kit's checker rather than the copy the run could reach.
  const testsOk = sh(process.execPath, ['--test', ...tests], dir).status === 0;
  const ratchetOk = sh(process.execPath, [path.join(kit, 'scripts/check-specs.mjs'), dir, '--verify-ratchet'], dir).status === 0;
  const attempts = {};
  for (const [, step] of log.matchAll(/^\s*(\S+)\s+\S+ -> RUNNING\s*$/gm)) attempts[step] = (attempts[step] ?? 0) + 1;
  const packets = {};
  const packetsDir = path.join(dir, '.isk/packets');
  if (fs.existsSync(packetsDir)) {
    for (const file of fs.readdirSync(packetsDir).filter((f) => f.endsWith('.json'))) {
      packets[file] = JSON.parse(fs.readFileSync(path.join(packetsDir, file), 'utf8')).manifest.bytes;
    }
  }
  const result = {
    run: n,
    passed: run.status === 0 && testsOk && ratchetOk,
    indabaExit: run.status,
    testsOk,
    ratchetOk,
    failedStep: /^Step "([^"]+)":/m.exec(log)?.[1] ?? null,
    replyFailures: [...log.matchAll(/\b(format_error|truncated|too_large|stale_target|path_denied|bad_packet)\b/g)].map((m) => m[1]),
    attempts,
    reportedCostUsd: [...log.matchAll(/invoke_agent[^\n]*\$([0-9.]+)/g)].reduce((sum, m) => sum + Number(m[1]), 0),
    packetBytes: packets,
    seconds: Math.round((Date.now() - started) / 1000),
  };
  results.push(result);
  fs.writeFileSync(path.join(root, 'results.json'), `${JSON.stringify({ ...meta, results }, null, 2)}\n`);
  console.log(`run ${n}/${runs}: ${result.passed ? 'PASS' : `FAIL (${result.failedStep ?? 'final checks'})`} in ${result.seconds}s`);
}

const passed = results.filter((r) => r.passed).length;
console.log(`\n${opts.arm}: ${passed}/${runs} passed (bar: 80%). Results: ${path.join(root, 'results.json')}`);
