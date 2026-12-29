#!/usr/bin/env node
// Measures what links save (docs/benchmark.md): the same real change to Indaba, with and without the files named.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const here = path.dirname(fileURLToPath(import.meta.url));
const { values: opts } = parseArgs({
  options: {
    indaba: { type: 'string', default: path.resolve(here, '../../../indaba') },
    runs: { type: 'string', default: '10' },
    model: { type: 'string', default: 'haiku' },
    out: { type: 'string', default: path.join(os.homedir(), 'isk-bench') },
    check: { type: 'boolean', default: false },
    arms: { type: 'string', default: 'links,files,search' },
  },
});

// Indaba PR #285. The agent gets the parent of this commit; its tests judge the result and are never shown.
const SOLUTION = '79a67f3';
const HIDDEN = [
  'packages/runners/test/specs/cost-source-ac01.test.ts',
  'packages/runners/test/specs/cost-source-ac02.test.ts',
  'packages/engine/test/specs/cost-source-ac03.test.ts',
  'packages/engine/test/specs/cost-source-ac04.test.ts',
  'packages/tui/test/specs/cost-source-ac05.test.ts',
  'packages/engine/test/step-executor.test.ts',
  'packages/tui/test/home-screen.test.ts',
];
const SUPPORT = ['packages/runners/test/specs/cost-source-support.ts', 'packages/engine/test/specs/cost-source-support.ts'];
const TOOLS = 'Read,Glob,Grep,Edit,Write';
const SOURCE_RE = /^packages\/[^/]+\/src\//;

const fail = (message) => {
  console.error(message);
  process.exit(2);
};
// What each arm appends to the task: the files and earlier specs, the files only, or nothing.
const APPENDIX = { links: 'links.md', files: 'files.md', search: null };
const arms = opts.arms.split(',');
const runs = Number(opts.runs);
if (!arms.every((arm) => Object.hasOwn(APPENDIX, arm)) || new Set(arms).size !== arms.length || !Number.isInteger(runs) || runs < 1 || !/^[\w.:-]+$/.test(opts.model)) {
  fail('Usage: node bench.mjs [--check] [--arms links,files,search] [--runs N] [--model ID] [--indaba DIR] [--out DIR]');
}

function sh(command, args, options = {}) {
  return spawnSync(command, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...options });
}
function git(cwd, ...args) {
  const run = sh('git', ['-c', 'core.autocrlf=false', ...args], { cwd });
  if (run.status !== 0) fail(`git ${args.join(' ')} failed in ${cwd}: ${run.stderr ?? run.error}`);
  return run.stdout;
}
/** pnpm is a .cmd file on Windows, which needs a shell. Its arguments here are all fixed. */
function pnpm(cwd, args) {
  return sh(`pnpm ${args.join(' ')}`, [], { cwd, shell: true, timeout: 15 * 60_000 });
}

const repo = path.resolve(opts.indaba);
if (sh('git', ['cat-file', '-e', `${SOLUTION}^{commit}`], { cwd: repo }).status !== 0) {
  fail(`Commit ${SOLUTION} is not in ${repo}. Run "git fetch" there, or pass --indaba.`);
}

const root = path.join(path.resolve(opts.out), `${new Date().toISOString().replaceAll(/[:.]/g, '-')}-links`);
fs.mkdirSync(root, { recursive: true });

/** A copy of the repository as it was before the change, with no later history to look at. */
function snapshot(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const archive = path.join(root, 'snapshot.tar');
  if (!fs.existsSync(archive)) git(repo, 'archive', '--format=tar', '-o', archive, `${SOLUTION}^`);
  // A relative name: some tar builds read "D:\..." as a remote host.
  const tar = sh('tar', ['-xf', path.relative(dir, archive)], { cwd: dir });
  if (tar.status !== 0) fail(`tar failed: ${tar.stderr ?? tar.error}`);
  git(dir, 'init', '-q');
  git(dir, 'add', '-A');
  git(dir, '-c', 'user.name=bench', '-c', 'user.email=bench@localhost', 'commit', '-qm', 'start');
}

const judgeDir = path.join(root, 'judge');
console.log('Preparing the judging copy (pnpm install, once)...');
snapshot(judgeDir);
const install = pnpm(judgeDir, ['install', '--frozen-lockfile', '--ignore-scripts']);
if (install.status !== 0) fail(`pnpm install failed:\n${install.stdout}${install.stderr}`);

/** Puts the hidden tests and the given source files onto a clean judging copy. Only source files are taken over. */
function judge(files, read) {
  git(judgeDir, 'checkout', '-q', '--', '.');
  git(judgeDir, 'clean', '-qfd');
  for (const file of files) {
    const target = path.join(judgeDir, file);
    const content = read(file);
    if (content === null) fs.rmSync(target, { force: true });
    else {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content);
    }
  }
  for (const file of [...HIDDEN, ...SUPPORT]) {
    fs.mkdirSync(path.dirname(path.join(judgeDir, file)), { recursive: true });
    fs.writeFileSync(path.join(judgeDir, file), git(repo, 'show', `${SOLUTION}:${file}`));
  }
  const tests = pnpm(judgeDir, ['exec', 'vitest', 'run', ...HIDDEN]);
  const types = pnpm(judgeDir, ['exec', 'tsc', '-p', 'tsconfig.json', '--noEmit']);
  return {
    testsOk: tests.status === 0,
    typesOk: types.status === 0,
    output: `${tests.stdout}${tests.stderr}\n${types.stdout}${types.stderr}`,
  };
}

const solutionFiles = git(repo, 'diff', '--name-only', `${SOLUTION}^`, SOLUTION)
  .split('\n')
  .filter((f) => SOURCE_RE.test(f));

if (opts.check) {
  const before = judge([], () => null);
  const after = judge(solutionFiles, (f) => git(repo, 'show', `${SOLUTION}:${f}`));
  console.log(`without the change: tests ${before.testsOk ? 'pass' : 'fail'} (must fail)`);
  console.log(`with the real change: tests ${after.testsOk ? 'pass' : 'fail'}, types ${after.typesOk ? 'pass' : 'fail'} (both must pass)`);
  const ok = !before.testsOk && after.testsOk && after.typesOk;
  if (!ok) console.log(after.output.slice(-4000));
  console.log(ok ? 'check ok' : 'check FAILED');
  process.exit(ok ? 0 : 1);
}

const task = fs.readFileSync(path.join(here, 'task.md'), 'utf8');
const prompts = Object.fromEntries(
  arms.map((arm) => [arm, APPENDIX[arm] ? `${task}\n${fs.readFileSync(path.join(here, APPENDIX[arm]), 'utf8')}` : task]),
);

function agent(dir, prompt) {
  const started = Date.now();
  const run = sh(
    'claude',
    ['-p', '--output-format', 'stream-json', '--verbose', '--model', opts.model, '--tools', TOOLS,
      '--permission-mode', 'acceptEdits', '--strict-mcp-config', '--no-chrome'],
    { cwd: dir, input: prompt, timeout: 20 * 60_000 },
  );
  if (run.error && run.error.code !== 'ETIMEDOUT') fail(`claude did not start: ${run.error.message}`);
  const events = (run.stdout ?? '').split('\n').flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
  const calls = events
    .filter((e) => e.type === 'assistant')
    .flatMap((e) => e.message?.content ?? [])
    .filter((c) => c.type === 'tool_use');
  const paths = calls.flatMap((c) => [c.input?.file_path, c.input?.path].filter(Boolean));
  const outside = paths.filter((p) => path.relative(fs.realpathSync(dir), path.resolve(dir, p)).startsWith('..'));
  const firstEdit = calls.findIndex((c) => c.name === 'Edit' || c.name === 'Write');
  const result = events.findLast((e) => e.type === 'result');
  return {
    log: `${run.stdout ?? ''}${run.stderr ?? ''}`,
    record: {
      model: events.find((e) => e.type === 'system' && e.model)?.model ?? 'unknown',
      finished: run.status === 0 && result?.is_error === false,
      seconds: Math.round((Date.now() - started) / 1000),
      costUsd: result?.total_cost_usd ?? null,
      inputTokens: result?.usage?.input_tokens ?? null,
      cacheWriteTokens: result?.usage?.cache_creation_input_tokens ?? null,
      cacheReadTokens: result?.usage?.cache_read_input_tokens ?? null,
      outputTokens: result?.usage?.output_tokens ?? null,
      turns: result?.num_turns ?? null,
      filesRead: new Set(calls.filter((c) => c.name === 'Read').map((c) => c.input?.file_path)).size,
      searches: calls.filter((c) => c.name === 'Glob' || c.name === 'Grep').length,
      callsBeforeFirstEdit: firstEdit === -1 ? null : firstEdit,
      outsidePaths: outside,
    },
  };
}

const commit = (dir) => sh('git', ['rev-parse', 'HEAD'], { cwd: dir }).stdout?.trim() || 'unknown';
const meta = { benchmark: 'links', solution: SOLUTION, model: opts.model, specKit: commit(here), node: process.version, platform: process.platform };
const results = [];

for (let n = 1; n <= runs; n += 1) {
  // Each run starts with the next arm, so a change over time does not favour one.
  const first = (n - 1) % arms.length;
  for (const arm of [...arms.slice(first), ...arms.slice(0, first)]) {
    const name = `run-${String(n).padStart(2, '0')}-${arm}`;
    const dir = path.join(root, name);
    snapshot(dir);
    const { log, record } = agent(dir, prompts[arm]);
    fs.writeFileSync(path.join(root, `${name}.jsonl`), log);
    git(dir, 'add', '-A');
    const changed = git(dir, 'diff', '--cached', '--name-only', '--no-renames').split('\n').filter(Boolean);
    const source = changed.filter((f) => SOURCE_RE.test(f));
    const verdict = judge(source, (f) => (fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f)) : null));
    fs.writeFileSync(path.join(root, `${name}.judge.log`), verdict.output);
    const result = {
      run: n,
      arm,
      passed: verdict.testsOk && verdict.typesOk,
      testsOk: verdict.testsOk,
      typesOk: verdict.typesOk,
      ...record,
      sourceFilesChanged: source,
      otherFilesChanged: changed.filter((f) => !SOURCE_RE.test(f)),
    };
    results.push(result);
    fs.writeFileSync(path.join(root, 'results.json'), `${JSON.stringify({ ...meta, results }, null, 2)}\n`);
    console.log(`run ${n}/${runs} ${arm}: ${result.passed ? 'PASS' : 'FAIL'} in ${result.seconds}s, $${result.costUsd ?? '?'}, read ${result.filesRead} files`);
  }
}

const mean = (rows, key) => rows.reduce((sum, r) => sum + (r[key] ?? 0), 0) / rows.length;
console.log('');
for (const arm of arms) {
  const rows = results.filter((r) => r.arm === arm);
  console.log(
    `${arm.padEnd(6)} passed ${rows.filter((r) => r.passed).length}/${rows.length}, mean $${mean(rows, 'costUsd').toFixed(4)}, ` +
      `${Math.round(mean(rows, 'seconds'))}s, ${mean(rows, 'filesRead').toFixed(1)} files read, ${mean(rows, 'searches').toFixed(1)} searches`,
  );
}
console.log(`Results: ${path.join(root, 'results.json')}`);
