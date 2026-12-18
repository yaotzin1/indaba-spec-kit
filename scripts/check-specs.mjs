#!/usr/bin/env node
/**
 * Zero-dependency reference validator, digest compiler, and SHA-256 ratchet verifier
 * for Indaba Spec Kit (Node 22+, Windows / macOS / Linux).
 *
 * Usage:
 *   node scripts/check-specs.mjs [project-dir] [--sync-digests] [--update-ratchet]
 *                                [--verify-ratchet] [--waive <rel-path>:<reason>]...
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const MAX_DIGEST_BYTES = 1024;
const MAX_PACKET_BYTES = 4096;
const SERVICE_ID_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;
const INVARIANT_RE = /^-\s+\*\*([A-Z0-9]+-INV-\d+)\*\*\s+\[([^\]]+)\]\s+\(`([^`]+)`\):\s+(.+)$/;
const PADDING_RE = /^\s*(?:N\/A|TBD|TODO|None\.?)\s*$/im;
const OPEN_MARKER_RE = /\[(?:OPEN|NEEDS CLARIFICATION|TBD)\]/i;

function parseCli(argv) {
  let root = '.';
  let syncDigests = false;
  let updateRatchet = false;
  let verifyRatchet = false;
  const waivers = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--sync-digests') {
      syncDigests = true;
    } else if (arg === '--update-ratchet') {
      updateRatchet = true;
    } else if (arg === '--verify-ratchet') {
      verifyRatchet = true;
    } else if (arg === '--waive') {
      const val = argv[i + 1];
      if (val === undefined) {
        throw new Error('--waive requires <relative-path>:<reason>');
      }
      waivers.push(val);
      i += 1;
    } else if (!arg.startsWith('-')) {
      root = arg;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return { root: path.resolve(root), syncDigests, updateRatchet, verifyRatchet, waivers };
}

function toPosix(relPath) {
  return relPath.split(path.sep).join('/');
}

function isConfined(baseReal, targetAbs) {
  const rel = path.relative(baseReal, targetAbs);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function globToRegExp(glob) {
  const normalized = glob.replaceAll('\\', '/').replace(/\/+$/, '/**');
  let pattern = '^';
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch === '*' && normalized[i + 1] === '*') {
      if (normalized[i + 2] === '/') {
        pattern += '(?:.*/)?';
        i += 2;
      } else {
        pattern += '.*';
        i += 1;
      }
    } else if (ch === '*') {
      pattern += '[^/]*';
    } else if (ch === '?') {
      pattern += '[^/]';
    } else {
      pattern += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`${pattern}$`);
}

/**
 * Minimal deterministic reader for `.isk/topology.yml` (subset of YAML used by topology manifests:
 * top-level `global_frozen` list and `services.<id>.{root, language, frozen, layers, provides, consumes}`).
 */
function parseTopology(text) {
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const globalFrozen = [];
  const services = new Map();
  let section = '';
  let currentService = null;
  let serviceField = '';
  let currentLayer = null;

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    const indent = raw.search(/\S/);

    if (indent === 0) {
      currentService = null;
      serviceField = '';
      currentLayer = null;
      if (trimmed === 'global_frozen:') section = 'global_frozen';
      else if (trimmed === 'services:') section = 'services';
      else section = '';
      continue;
    }

    if (section === 'global_frozen' && trimmed.startsWith('- ')) {
      globalFrozen.push(unquote(trimmed.slice(2).trim()));
      continue;
    }

    if (section === 'services') {
      if (indent === 2 && trimmed.endsWith(':')) {
        const id = trimmed.slice(0, -1).trim();
        currentService = {
          id,
          root: '.',
          language: 'other',
          frozen: [],
          layers: [],
          provides: [],
          consumes: [],
        };
        services.set(id, currentService);
        serviceField = '';
        currentLayer = null;
      } else if (currentService !== null && indent === 4) {
        currentLayer = null;
        const colon = trimmed.indexOf(':');
        if (colon === -1) continue;
        const key = trimmed.slice(0, colon).trim();
        const rest = trimmed.slice(colon + 1).trim();
        serviceField = key;
        if (key === 'root' && rest !== '') currentService.root = unquote(rest);
        if (key === 'language' && rest !== '') currentService.language = unquote(rest);
      } else if (currentService !== null && indent >= 6) {
        if (serviceField === 'frozen' && trimmed.startsWith('- ')) {
          currentService.frozen.push(unquote(trimmed.slice(2).trim()));
        } else if (serviceField === 'layers' && indent === 6 && trimmed.endsWith(':')) {
          currentLayer = trimmed.slice(0, -1).trim();
          currentService.layers.push(currentLayer);
        } else if ((serviceField === 'provides' || serviceField === 'consumes') && trimmed.startsWith('- path:')) {
          const p = unquote(trimmed.slice('- path:'.length).trim());
          currentService[serviceField].push(p);
        } else if ((serviceField === 'provides' || serviceField === 'consumes') && trimmed.startsWith('- ') && !trimmed.includes(':')) {
          currentService[serviceField].push(unquote(trimmed.slice(2).trim()));
        }
      }
    }
  }
  return { globalFrozen, services };
}

function unquote(val) {
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    return val.slice(1, -1);
  }
  return val;
}

function parseServiceSpec(specText, label, errors) {
  const lines = specText.replaceAll('\r\n', '\n').split('\n');
  let summary = '';
  const invariants = [];
  const seenIds = new Set();

  for (const line of lines) {
    if (line.startsWith('> Summary:')) {
      summary = line.slice('> Summary:'.length).trim();
    }
    if (line.startsWith('- **') && line.includes('-INV-')) {
      const m = INVARIANT_RE.exec(line.trim());
      if (!m) {
        errors.push(`${label}: malformed invariant line (expected "- **SVC-INV-01** [glob] (\`test\`): WHEN ..."): ${line.trim()}`);
        continue;
      }
      const [, id, scopes, testFile, statement] = m;
      if (seenIds.has(id)) {
        errors.push(`${label}: duplicate invariant ID "${id}"`);
      }
      seenIds.add(id);
      if (!/\bWHEN\b[\s\S]+\bSHALL\b/.test(statement)) {
        errors.push(`${label}: invariant "${id}" must use testable EARS "WHEN ... SHALL ..." phrasing`);
      }
      invariants.push({ id, scopes: scopes.split(',').map((s) => s.trim()), testFile, statement });
    }
  }
  if (summary === '') {
    errors.push(`${label}: missing "> Summary: <one sentence>" header`);
  }
  return { summary, invariants };
}

function buildServiceDigest(service, parsedSpec) {
  const lines = [
    `# Digest: ${service.id}`,
    `<!-- generated by check-specs.mjs -- do not edit by hand -->`,
    `Root: \`${service.root}\` | Language: \`${service.language}\` | Layers: ${service.layers.length > 0 ? service.layers.join(' -> ') : 'none'}`,
    `Summary: ${parsedSpec.summary}`,
  ];
  if (service.provides.length > 0) {
    lines.push(`Provides: ${service.provides.map((p) => `\`${p}\``).join(', ')}`);
  }
  if (service.consumes.length > 0) {
    lines.push(`Consumes: ${service.consumes.map((p) => `\`${p}\``).join(', ')}`);
  }
  lines.push(`Active invariants (${parsedSpec.invariants.length}):`);
  for (const inv of parsedSpec.invariants) {
    lines.push(`- ${inv.id} [${inv.scopes.join(', ')}] -> \`${inv.testFile}\``);
  }
  return `${lines.join('\n')}\n`;
}

function walkFiles(baseReal, dirAbs, out = []) {
  if (!fs.existsSync(dirAbs)) return out;
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '.indaba') continue;
    const full = path.join(dirAbs, entry.name);
    const stat = fs.lstatSync(full);
    if (stat.isSymbolicLink()) {
      const target = fs.realpathSync(full);
      if (!isConfined(baseReal, target)) {
        throw new Error(`Symlink escapes workspace root: ${toPosix(path.relative(baseReal, full))}`);
      }
      if (fs.statSync(target).isFile()) out.push(toPosix(path.relative(baseReal, full)));
    } else if (stat.isDirectory()) {
      walkFiles(baseReal, full, out);
    } else if (stat.isFile()) {
      out.push(toPosix(path.relative(baseReal, full)));
    }
  }
  return out;
}

function sha256File(absPath) {
  const hash = createHash('sha256');
  hash.update(fs.readFileSync(absPath));
  return hash.digest('hex');
}

function parseWaivers(rawWaivers, errors) {
  const map = new Map();
  for (const entry of rawWaivers) {
    const idx = entry.indexOf(':');
    if (idx <= 0) {
      errors.push(`Invalid --waive "${entry}" (expected <relative-path>:<non-empty reason>)`);
      continue;
    }
    const rel = entry.slice(0, idx).trim().replaceAll('\\', '/').replace(/^\/+/, '');
    const reason = entry.slice(idx + 1).trim();
    if (rel === '' || /[*?[\]]/.test(rel) || rel.split('/').includes('..')) {
      errors.push(`Invalid waiver path "${rel}" (wildcards and ".." are forbidden)`);
      continue;
    }
    if (reason === '' || reason.length > 300) {
      errors.push(`Waiver for "${rel}" requires a non-empty reason of at most 300 characters`);
      continue;
    }
    map.set(rel, reason);
  }
  return map;
}

function checkActiveChanges(baseReal, errors) {
  const activeDir = path.join(baseReal, 'changes', 'active');
  if (!fs.existsSync(activeDir)) return 0;
  let count = 0;

  for (const entry of fs.readdirSync(activeDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    count += 1;
    const changeDir = path.join(activeDir, entry.name);
    const mdFiles = fs.readdirSync(changeDir).filter((f) => f.endsWith('.md'));
    if (mdFiles.length === 0) {
      errors.push(`changes/active/${entry.name}: contains no Markdown specification file`);
      continue;
    }
    for (const file of mdFiles) {
      const rel = `changes/active/${entry.name}/${file}`;
      const text = fs.readFileSync(path.join(changeDir, file), 'utf8');
      if (PADDING_RE.test(text)) {
        errors.push(`${rel}: contains forbidden boilerplate padding ("N/A", "TBD", "TODO", or standalone "None")`);
      }
      if (OPEN_MARKER_RE.test(text)) {
        errors.push(`${rel}: contains unresolved marker ([OPEN], [NEEDS CLARIFICATION], or [TBD])`);
      }
      if (file === 'bugfix.md' || file === 'delta.md' || file === 'contract-delta.md' || file === 'spec.md') {
        if (!/^---\r?\n[\s\S]+?\r?\n---\r?\n/.test(text)) {
          errors.push(`${rel}: missing YAML frontmatter (id, track, services, touches, supersedes, status)`);
        }
      }
    }
  }

  const packetsDir = path.join(baseReal, '.isk', 'packets');
  if (fs.existsSync(packetsDir)) {
    for (const file of fs.readdirSync(packetsDir).filter((f) => f.endsWith('.md'))) {
      const bytes = Buffer.byteLength(fs.readFileSync(path.join(packetsDir, file), 'utf8'), 'utf8');
      if (bytes > MAX_PACKET_BYTES) {
        errors.push(`.isk/packets/${file}: ${bytes} bytes exceeds ${MAX_PACKET_BYTES}-byte task packet ceiling (INV-ISK-01)`);
      }
    }
  }
  return count;
}

function main() {
  const opts = parseCli(process.argv.slice(2));
  const baseReal = fs.realpathSync(opts.root);
  const errors = [];

  const topologyPath = path.join(baseReal, '.isk', 'topology.yml');
  if (!fs.existsSync(topologyPath)) {
    console.error(`Missing .isk/topology.yml in ${baseReal}`);
    process.exit(1);
  }

  const topology = parseTopology(fs.readFileSync(topologyPath, 'utf8'));
  if (topology.services.size === 0) {
    errors.push('.isk/topology.yml declares no services');
  }

  const frozenRegExps = topology.globalFrozen.map((g) => globToRegExp(g));

  for (const [id, svc] of topology.services) {
    if (!SERVICE_ID_RE.test(id)) {
      errors.push(`.isk/topology.yml: service id "${id}" must match ${SERVICE_ID_RE}`);
    }
    const svcAbs = path.resolve(baseReal, svc.root);
    if (!isConfined(baseReal, svcAbs) || !fs.existsSync(svcAbs)) {
      errors.push(`.isk/topology.yml: service "${id}" root "${svc.root}" is missing or escapes workspace`);
      continue;
    }

    const prefix = svc.root === '.' ? '' : `${svc.root.replaceAll('\\', '/').replace(/\/+$/, '')}/`;
    for (const fg of svc.frozen) {
      frozenRegExps.push(globToRegExp(`${prefix}${fg}`));
    }

    const specPath = path.join(svcAbs, 'SPEC.md');
    const digestPath = path.join(svcAbs, 'DIGEST.md');
    const specLabel = `${prefix}SPEC.md`;
    const digestLabel = `${prefix}DIGEST.md`;

    if (!fs.existsSync(specPath)) {
      errors.push(`${specLabel}: missing service capability ledger`);
      continue;
    }
    const specText = fs.readFileSync(specPath, 'utf8');
    if (PADDING_RE.test(specText)) {
      errors.push(`${specLabel}: contains forbidden boilerplate padding`);
    }
    const parsed = parseServiceSpec(specText, specLabel, errors);
    const expectedDigest = buildServiceDigest(svc, parsed);
    const digestBytes = Buffer.byteLength(expectedDigest, 'utf8');

    if (digestBytes > MAX_DIGEST_BYTES) {
      errors.push(`${digestLabel}: generated digest is ${digestBytes} bytes, exceeding ${MAX_DIGEST_BYTES}-byte limit (INV-ISK-01)`);
    }
    if (opts.syncDigests) {
      fs.writeFileSync(digestPath, expectedDigest, 'utf8');
    } else if (!fs.existsSync(digestPath)) {
      errors.push(`${digestLabel}: missing (run with --sync-digests)`);
    } else if (fs.readFileSync(digestPath, 'utf8').replaceAll('\r\n', '\n') !== expectedDigest) {
      errors.push(`${digestLabel}: out of sync with ${specLabel} and .isk/topology.yml (run with --sync-digests)`);
    }
  }

  const activeCount = checkActiveChanges(baseReal, errors);
  const allFiles = walkFiles(baseReal, baseReal).sort();
  const matchedFrozen = allFiles.filter((rel) => frozenRegExps.some((re) => re.test(rel)));
  const lockPath = path.join(baseReal, '.isk', 'ratchet.lock.json');

  if (opts.updateRatchet) {
    const filesObj = {};
    for (const rel of matchedFrozen) {
      filesObj[rel] = { sha256: sha256File(path.join(baseReal, rel)) };
    }
    fs.writeFileSync(lockPath, `${JSON.stringify({ version: 1, files: filesObj }, null, 2)}\n`, 'utf8');
  }

  let lockedCount = 0;
  let waivedCount = 0;
  if (opts.verifyRatchet) {
    const waivers = parseWaivers(opts.waivers, errors);
    if (!fs.existsSync(lockPath)) {
      errors.push('.isk/ratchet.lock.json is missing (run with --update-ratchet first)');
    } else {
      const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      const entries = Object.entries(lock.files ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      lockedCount = entries.length;
      for (const [rel, meta] of entries) {
        const abs = path.resolve(baseReal, rel);
        let status = 'ok';
        if (!isConfined(baseReal, abs) || !fs.existsSync(abs)) {
          status = 'deleted';
        } else if (!fs.lstatSync(abs).isFile()) {
          status = 'replaced';
        } else if (sha256File(abs) !== meta.sha256) {
          status = 'modified';
        }
        if (status !== 'ok') {
          if (waivers.has(rel)) {
            waivedCount += 1;
          } else {
            errors.push(`ratchet violation: ${rel} (${status}) -- restore file or pass an operator --waive <path>:<reason>`);
          }
        }
      }
    }
  }

  if (errors.length > 0) {
    console.error(`indaba-spec-kit check failed (${errors.length} problem${errors.length === 1 ? '' : 's'}):`);
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log(
    `indaba-spec-kit ok: ${topology.services.size} service(s), ${activeCount} active change(s), digests <= ${MAX_DIGEST_BYTES}B` +
      (opts.verifyRatchet ? `, ratchet verified (${lockedCount} locked, ${waivedCount} waived)` : ''),
  );
}

main();
