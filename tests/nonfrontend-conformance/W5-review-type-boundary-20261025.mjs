import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = join(artifacts, 'W5/private-type-boundary-20261025');
const free = () => { const s = statfsSync(source); return s.bavail * s.bsize; };
assert.equal(existsSync(root), false); assert.ok(free() >= 10 * 1024 ** 3);
mkdirSync(root);
const preserved = [];
const copies = {};
for (const id of ['type-boundary-behavior', 'type-authority-source']) {
  const authorBase = join(artifacts, 'W6/remediation', id + '-20261025');
  const author = join(authorBase, 'PilotDeck');
  const manifestPath = join(author, 'candidate-manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const candidate = join(root, id, 'candidate');
  mkdirSync(candidate, { recursive: true });
  const originals = [...manifest.files.map(file => join(author, file)), manifestPath];
  originals.push(join(authorBase, id === 'type-authority-source' ? 'source-review.json' : 'receipt.json'));
  if (id === 'type-boundary-behavior') originals.push(join(authorBase, id + '-20261025.log'));
  for (const file of originals) preserved.push({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs });
  for (const file of manifest.files) {
    assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
    mkdirSync(dirname(join(candidate, file)), { recursive: true });
    copyFileSync(join(author, file), join(candidate, file));
  }
  symlinkSync(join(source, 'node_modules'), join(candidate, 'node_modules'));
  const candidatePath = join(root, id, 'candidate.json');
  const currentDrift = manifest.files.filter(file => !existsSync(join(source, file)) || !readFileSync(join(source, file)).equals(readFileSync(join(candidate, file))));
  const record = { author, candidate, files: manifest.files, current_drift: currentDrift,
    dependency_boundary: 'Workspace node_modules borrowed;not independently frozen', whole_clause_pass: false };
  writeFileSync(candidatePath, JSON.stringify(record, null, 2));
  copies[id] = { ...record, candidatePath };
}

const selected = copies['type-boundary-behavior'];
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' };
delete env.NODE_OPTIONS;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out',
  XDG_CONFIG_HOME: 'config', XDG_CACHE_HOME: 'cache', XDG_DATA_HOME: 'data', W6_ARTIFACT_ROOT: 'runtime' })) {
  env[key] = join(root, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR; env.W5_ARTIFACT_ROOT = env.W6_ARTIFACT_ROOT;
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=20000',
  'tests/nonfrontend-conformance/W6-type-boundary-behavior.spec.mjs'];
const beforeFree = free(); assert.ok(beforeFree >= 10 * 1024 ** 3);
const started_at = new Date().toISOString();
const execution = spawnSync(process.execPath, args, { cwd: selected.candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
const log = (execution.stdout ?? '') + (execution.stderr ?? '');
const artifact = join(root, 'test.log'); writeFileSync(artifact, log);
const counts = {};
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const drift = Object.entries(copies).flatMap(([id, copy]) => copy.files
  .filter(file => !readFileSync(join(copy.author, file)).equals(readFileSync(join(copy.candidate, file))))
  .map(file => ({ id, file })));
const changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || statSync(item.file).mtimeMs !== item.mtime_ms).map(item => item.file);
const receipt = { run_id: 'W5-W6-TYPE-BOUNDARY-INDEPENDENT-20261025', started_at, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: selected.candidate, exit_code: execution.status, signal: execution.signal,
  artifact, counts, passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)), candidate: selected.candidatePath,
  source_review_candidate: copies['type-authority-source'].candidatePath, copies, drift, author_changed: changed,
  preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms, unchanged: !changed.includes(file) })),
  executable_assertions: 8, structural_assertions: 1, free_bytes_before: beforeFree, free_bytes_after: free(),
  single_serial_runner: true, tsx_cache_disabled: true, classification: 'INDEPENDENT_FINITE_VALIDATION_MAPPING_AND_STRUCTURE',
  whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ counts, exit_code: execution.status, drift, author_changed: changed,
  current_drift: Object.fromEntries(Object.entries(copies).map(([id, value]) => [id, value.current_drift])) }));
assert.equal(execution.status, 0); assert.equal(execution.signal, null);
assert.deepEqual(counts, { tests: 9, pass: 9, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(drift, []); assert.deepEqual(changed, []);
