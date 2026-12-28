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
import { fileURLToPath } from 'node:url';

const MAX_DIGEST_BYTES = 1024;
export const MAX_PACKET_BYTES = 4096;
export const MAX_OVERRIDE_BYTES = 16384;
export const MAX_CODE_BYTES = 16384;
const SERVICE_ID_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;
const INVARIANT_RE = /^-\s+\*\*([A-Z0-9]+-INV-\d+)\*\*\s+\[([^\]]+)\]\s+\(`([^`]+)`\):\s+(.+)$/;
const PADDING_RE = /^\s*(?:N\/A|TBD|TODO|None\.?)\s*$/im;
const SUPERSEDES_INV_RE = /^[A-Z0-9]+-INV-\d+$/;
const SUPERSEDES_LEGACY_RE = /^([A-Za-z0-9][A-Za-z0-9_-]*):(AC-\d+[a-z]?)$/;
const EXEMPT_RE = /fails-first:\s*exempt/i;
const EXEMPT_EXACT = 'fails-first: exempt (negative-baseline)';
const TEST_FILE_RE = /\.(?:test|spec)\.[^/]+$/;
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
  let item = null;
  const errors = [];

  const closeItem = () => {
    if (item === null) return;
    const { entry, list, line } = item;
    item = null;
    const where = `.isk/topology.yml:${line}`;
    if (!entry.path) {
      errors.push(`${where}: contract entry has no "path"`);
      return;
    }
    if (entry.kind !== 'wire' && entry.kind !== 'module') {
      errors.push(`${where}: contract kind "${entry.kind}" must be "wire" or "module"`);
    } else if (entry.kind === 'module' && !/(?:\.d\.ts|(?:^|\/)api-surface\.md)$/.test(entry.path)) {
      errors.push(`${where}: module contract "${entry.path}" must be a *.d.ts or api-surface.md file`);
    }
    list.push(entry.kind === 'module' ? { path: entry.path, kind: 'module' } : { path: entry.path, kind: 'wire' });
  };
  const readKey = (text, line) => {
    const m = /^([A-Za-z0-9_]+):(?:\s+(.*))?$/.exec(text);
    if (!m) {
      errors.push(`.isk/topology.yml:${line}: unreadable contract entry "${text}"`);
    } else if (m[1] === 'path' || m[1] === 'kind') {
      item.entry[m[1]] = unquote(stripComment(m[2] ?? ''));
    }
  };

  for (const [index, raw] of lines.entries()) {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    const indent = raw.search(/\S/);
    const lineNo = index + 1;
    if (indent <= 4) closeItem();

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
        if ((serviceField === 'provides' || serviceField === 'consumes') && trimmed.startsWith('- ')) {
          errors.push(`.isk/topology.yml:${lineNo}: indent "${serviceField}" entries by six spaces`);
          continue;
        }
        const colon = trimmed.indexOf(':');
        if (colon === -1) continue;
        const key = trimmed.slice(0, colon).trim();
        const rest = trimmed.slice(colon + 1).trim();
        serviceField = key;
        if (key === 'root' && rest !== '') currentService.root = unquote(rest);
        if (key === 'language' && rest !== '') currentService.language = unquote(rest);
        if ((key === 'provides' || key === 'consumes') && !['', '[]'].includes(stripComment(rest))) {
          errors.push(`.isk/topology.yml:${lineNo}: "${key}" must be a block list or []`);
        }
      } else if (currentService !== null && indent >= 6) {
        if (serviceField === 'frozen' && trimmed.startsWith('- ')) {
          currentService.frozen.push(unquote(trimmed.slice(2).trim()));
        } else if (serviceField === 'layers' && indent === 6 && trimmed.endsWith(':')) {
          currentLayer = trimmed.slice(0, -1).trim();
          currentService.layers.push(currentLayer);
        } else if (serviceField === 'provides' || serviceField === 'consumes') {
          if (indent === 6 && trimmed.startsWith('- ')) {
            closeItem();
            const value = trimmed.slice(2).trim();
            item = { entry: { kind: 'wire', path: '' }, list: currentService[serviceField], line: lineNo };
            if (/^[A-Za-z0-9_]+:(?:\s|$)/.test(value)) readKey(value, lineNo);
            else if (value.startsWith('{')) readKey(value, lineNo);
            else item.entry.path = unquote(stripComment(value));
          } else if (indent === 8 && item !== null && !trimmed.startsWith('- ')) {
            readKey(trimmed, lineNo);
          } else if (indent < 8 || item === null) {
            // Deeper lines, and list items under a key such as `exports`, belong to the current entry.
            errors.push(`.isk/topology.yml:${lineNo}: unreadable contract entry "${trimmed}"`);
          }
        }
      }
    }
  }
  closeItem();
  return { globalFrozen, services, errors };
}

function stripComment(val) {
  const quoted = /^("[^"]*"|'[^']*')\s*(?:#.*)?$/.exec(val);
  return quoted ? quoted[1] : val.replace(/(^|\s+)#.*$/, '').trim();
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

function formatContract(contract) {
  return contract.kind === 'module' ? `\`${contract.path}\` (module)` : `\`${contract.path}\``;
}

function buildServiceDigest(service, parsedSpec) {
  const lines = [
    `# Digest: ${service.id}`,
    `<!-- generated by check-specs.mjs -- do not edit by hand -->`,
    `Root: \`${service.root}\` | Language: \`${service.language}\` | Layers: ${service.layers.length > 0 ? service.layers.join(' -> ') : 'none'}`,
    `Summary: ${parsedSpec.summary}`,
  ];
  if (service.provides.length > 0) {
    lines.push(`Provides: ${service.provides.map(formatContract).join(', ')}`);
  }
  if (service.consumes.length > 0) {
    lines.push(`Consumes: ${service.consumes.map(formatContract).join(', ')}`);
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

function waiverProblem(rel, reason, invariantTests, superseded) {
  const invariants = invariantTests.get(rel);
  if (invariants) {
    const missing = invariants.filter((id) => !superseded.has(id));
    return missing.length > 0 ? `no active change supersedes ${missing.join(', ')}` : null;
  }
  if (!TEST_FILE_RE.test(rel)) return null;
  const cited = reason.split(/[\s,;()]+/).map((word) => word.replace(/[.:]+$/, ''));
  return cited.some((word) => superseded.has(word)) ? null : 'the reason must cite an entry of an active "supersedes"';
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

function parseSupersedes(frontmatter) {
  const lines = frontmatter.split('\n');
  const at = lines.findIndex((l) => l.startsWith('supersedes:'));
  if (at === -1) return [];
  const inline = lines[at].slice('supersedes:'.length).replace(/\s+#.*$/, '').trim();
  let values = [];
  if (inline === '') {
    for (const line of lines.slice(at + 1)) {
      const m = /^\s+-\s+(.*)$/.exec(line);
      if (!m) break;
      values.push(stripComment(m[1].trim()));
    }
  } else if (inline.startsWith('[') && inline.endsWith(']')) {
    values = inline.slice(1, -1).split(',').map((v) => v.trim()).filter((v) => v !== '');
  } else {
    values = [inline];
  }
  return values.map(unquote);
}

function checkSupersedes(baseReal, ids, invariantIds, rel, errors) {
  for (const id of ids) {
    if (SUPERSEDES_INV_RE.test(id)) {
      if (!invariantIds.has(id)) errors.push(`${rel}: supersedes "${id}", which is not in any SPEC.md ledger`);
      continue;
    }
    const legacy = SUPERSEDES_LEGACY_RE.exec(id);
    if (!legacy) {
      errors.push(`${rel}: invalid supersedes entry "${id}" (expected an INV-* ID or <spec>:<AC-ID>)`);
      continue;
    }
    const specPath = path.join(baseReal, 'specs', legacy[1], 'spec.md');
    if (!fs.existsSync(specPath) || !new RegExp(`\\b${legacy[2]}\\b`).test(fs.readFileSync(specPath, 'utf8'))) {
      errors.push(`${rel}: supersedes "${id}", but specs/${legacy[1]}/spec.md does not define ${legacy[2]}`);
    }
  }
}

/** Splits Markdown into list items and paragraphs, so an exemption binds only to tests named beside it. */
function markdownBlocks(text) {
  const blocks = [];
  let current = [];
  const flush = () => {
    if (current.length > 0) blocks.push(current.join('\n'));
    current = [];
  };
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.startsWith('#')) flush();
    else {
      if (/^\s*(?:[-*]|\d+\.)\s/.test(line)) flush();
      current.push(line);
    }
  }
  flush();
  return blocks;
}

function checkExemptions(body, frontmatter, file, rel, errors) {
  if (!EXEMPT_RE.test(body)) return;
  if (file !== 'bugfix.md' && file !== 'delta.md') {
    errors.push(`${rel}: a fails-first exemption is allowed only in bugfix.md or delta.md`);
    return;
  }
  const approver = /^exemptions_approved_by:[ \t]*(.*)$/m.exec(frontmatter);
  const name = approver ? unquote(stripComment(approver[1].trim())).trim() : '';
  if (name === '' || name.startsWith('<')) {
    errors.push(`${rel}: a fails-first exemption needs a person named in "exemptions_approved_by"`);
  }
  const exempt = new Set();
  const tests = new Set();
  for (const block of markdownBlocks(body)) {
    const found = [...block.matchAll(/`([^`\s]+)`/g)].map((m) => m[1]).filter((p) => TEST_FILE_RE.test(p));
    for (const test of found) tests.add(test);
    if (!EXEMPT_RE.test(block)) continue;
    if (!block.includes(EXEMPT_EXACT)) errors.push(`${rel}: write the exemption exactly as "${EXEMPT_EXACT}"`);
    if (found.length === 0) errors.push(`${rel}: an exemption must sit in the same item as its test path`);
    for (const test of found) exempt.add(test);
  }
  if (![...tests].some((test) => !exempt.has(test))) {
    errors.push(`${rel}: at least one test must not be exempt from fails-first`);
  }
}

/** The spec byte limit an active change declares with a reason, or the default. */
function specOverride(baseReal, changeId) {
  const activeDir = path.join(baseReal, 'changes', 'active');
  if (!fs.existsSync(activeDir) || !fs.readdirSync(activeDir).includes(changeId)) return MAX_PACKET_BYTES;
  let limit = MAX_PACKET_BYTES;
  for (const name of ['bugfix.md', 'delta.md', 'contract-delta.md', 'spec.md']) {
    const file = path.join(activeDir, changeId, name);
    if (!fs.existsSync(file)) continue;
    const match = /^---\n([\s\S]+?)\n---\n/.exec(fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n'));
    if (!match) continue;
    const read = (key) => unquote(stripComment((new RegExp(`^${key}:[ \\t]*(.*)$`, 'm').exec(match[1])?.[1] ?? '').trim()));
    const value = Number(read('max_packet_bytes'));
    if (Number.isInteger(value) && value <= MAX_OVERRIDE_BYTES && read('max_packet_reason') !== '') limit = Math.max(limit, value);
  }
  return limit;
}

function checkActiveChanges(baseReal, invariantIds, superseded, errors) {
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
      const normalized = text.replaceAll('\r\n', '\n');
      const match = /^---\n([\s\S]+?)\n---\n/.exec(normalized);
      const frontmatter = match ? match[1] : '';
      checkExemptions(match ? normalized.slice(match[0].length) : normalized, frontmatter, file, rel, errors);
      if (file === 'bugfix.md' || file === 'delta.md' || file === 'contract-delta.md' || file === 'spec.md') {
        if (!match) {
          errors.push(`${rel}: missing YAML frontmatter (id, track, services, touches, supersedes, status)`);
          continue;
        }
        const ids = parseSupersedes(frontmatter);
        checkSupersedes(baseReal, ids, invariantIds, rel, errors);
        for (const id of ids) superseded.add(id);
      }
    }
  }

  const packetsDir = path.join(baseReal, '.isk', 'packets');
  if (fs.existsSync(packetsDir)) {
    for (const file of fs.readdirSync(packetsDir).filter((f) => f.endsWith('.md'))) {
      const bytes = Buffer.byteLength(fs.readFileSync(path.join(packetsDir, file), 'utf8'), 'utf8');
      // A compiled packet records its spec and code bytes, which have separate budgets (docs/task-packet.md).
      const jsonPath = path.join(packetsDir, `${file.slice(0, -3)}.json`);
      if (fs.existsSync(jsonPath)) {
        const packet = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
        const { spec, code } = packet.manifest?.bytes ?? {};
        if (!(spec <= MAX_OVERRIDE_BYTES && code <= MAX_CODE_BYTES && spec + code === bytes)) {
          errors.push(`.isk/packets/${file}: byte counts exceed the budgets or do not match the prompt (INV-ISK-01)`);
        } else if (spec > MAX_PACKET_BYTES && spec > specOverride(baseReal, packet.change)) {
          errors.push(`.isk/packets/${file}: ${spec} spec bytes need "max_packet_bytes" and "max_packet_reason" in the change (INV-ISK-01)`);
        }
      } else if (bytes > MAX_PACKET_BYTES) {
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

  errors.push(...topology.errors);
  const invariantIds = new Set();
  const invariantTests = new Map();
  const superseded = new Set();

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
    for (const inv of parsed.invariants) {
      invariantIds.add(inv.id);
      const testPath = `${prefix}${inv.testFile}`;
      invariantTests.set(testPath, [...(invariantTests.get(testPath) ?? []), inv.id]);
    }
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

  const activeCount = checkActiveChanges(baseReal, invariantIds, superseded, errors);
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
      const locked = new Set(entries.map(([rel]) => rel));
      for (const rel of waivers.keys()) {
        if (!locked.has(rel)) errors.push(`waiver for "${rel}" matches no file in .isk/ratchet.lock.json`);
      }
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
            const problem = waiverProblem(rel, waivers.get(rel), invariantTests, superseded);
            if (problem) errors.push(`waiver for "${rel}" rejected: ${problem}`);
            else waivedCount += 1;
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

export { globToRegExp, isConfined, markdownBlocks, parseServiceSpec, parseTopology, stripComment, toPosix, unquote };

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
