import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = join(artifacts, 'W5/private-telemetry-storage-20261025');
const free = () => { const s = statfsSync(source); return s.bavail * s.bsize; };
assert.equal(existsSync(root), false); assert.ok(free() >= 10 * 1024 ** 3); mkdirSync(root);
const groups = [
  { id: 'persist-retry', prefix: 'telemetry-persist-retry', fixture: 'W6-telemetry-persist-retry.spec.mjs', evidence: ['persist-retry', 'persist-remove-retry'] },
  { id: 'atomic-persist', prefix: 'telemetry-atomic-persist', fixture: 'W6-telemetry-atomic-persist.spec.mjs', evidence: ['partial-write', 'rename'] },
];
const receipts = [];
for (const group of groups) {
  const authorBase = join(artifacts, 'W6/remediation', group.prefix + '-fixed-20261025');
  const author = join(authorBase, 'PilotDeck'), redBase = join(artifacts, 'W6/remediation', group.prefix + '-red-20261025');
  const fixture = 'tests/nonfrontend-conformance/' + group.fixture;
  assert.ok(readFileSync(join(author, fixture)).equals(readFileSync(join(redBase, 'PilotDeck', fixture))));
  const manifest = JSON.parse(readFileSync(join(author, 'candidate-manifest.json'), 'utf8'));
  const files = manifest.files;
  const preserved = [...files.map(file => join(author, file)), join(authorBase, 'receipt.json'), join(authorBase, group.prefix + '-fixed-20261025.log'),
    join(redBase, 'receipt.json'), join(redBase, group.prefix + '-red-20261025.log'), join(redBase, 'PilotDeck', fixture),
    join(redBase, 'PilotDeck/src/telemetry/sender.ts')].map(file => ({ file, bytes: readFileSync(file), mtime: statSync(file).mtimeMs }));
  const destination = join(root, group.id), candidate = join(destination, 'candidate'); mkdirSync(candidate, { recursive: true });
  for (const file of files) { assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
    mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file)); }
  symlinkSync(join(source, 'node_modules'), join(candidate, 'node_modules'));
  const candidatePath = join(destination, 'candidate.json');
  writeFileSync(candidatePath, JSON.stringify({ source: author, candidate, files, dependency_boundary: 'Shared node_modules borrowed;not independently frozen', whole_clause_pass: false }, null, 2));
  const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1',
    W6_ARTIFACT_ROOT: join(destination, 'runtime'), W5_ARTIFACT_ROOT: join(destination, 'runtime'),
    TMPDIR: join(destination, 'tmp'), PILOT_HOME: join(destination, 'home'), PILOT_OUTPUT_DIR: join(destination, 'out'),
    XDG_CONFIG_HOME: join(destination, 'config'), XDG_CACHE_HOME: join(destination, 'cache'), XDG_DATA_HOME: join(destination, 'data') };
  delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
  for (const key of ['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR', 'XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_DATA_HOME']) mkdirSync(env[key]);
  const beforeFree = free(); assert.ok(beforeFree >= 10 * 1024 ** 3);
  const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=20000', fixture];
  const started = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
  const log = (result.stdout ?? '') + (result.stderr ?? ''); writeFileSync(join(destination, 'test.log'), log);
  const execution = { started_at: started, finished_at: new Date().toISOString(), command: [process.execPath, ...args], cwd: candidate,
    exit_code: result.status, signal: result.signal };
  writeFileSync(join(destination, 'execution.json'), JSON.stringify(execution, null, 2));
  const counts = {};
  for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
  const evidence = group.evidence.map(name => JSON.parse(readFileSync(join(env.W6_ARTIFACT_ROOT, name, 'evidence.json'), 'utf8')));
  const drift = files.filter(file => !readFileSync(join(author, file)).equals(readFileSync(join(candidate, file))));
  const changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || statSync(item.file).mtimeMs !== item.mtime).map(item => item.file);
  const preservation = preserved.map(({ file, bytes, mtime }) => ({ file, size: bytes.length, mtime, unchanged: !changed.includes(file) }));
  const receipt = { ...execution, run_id: 'W5-W6-TELEMETRY-' + group.id.toUpperCase() + '-20261025', candidate: candidatePath,
    source_files: files.length, counts, artifact: join(destination, 'test.log'), evidence, drift, original_paths: preservation,
    author_changed: changed, original_red_fixture_equal: true, free_bytes_before: beforeFree, free_bytes_after: free(),
    single_serial_runner: true, tsx_cache_disabled: true, classification: 'INDEPENDENT_BOUNDED_ORIGINAL_STORAGE_ASSERTIONS',
    whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
  writeFileSync(join(destination, 'receipt.json'), JSON.stringify(receipt, null, 2)); receipts.push(receipt);
  console.log(JSON.stringify({ group: group.id, counts, exit_code: result.status, drift, author_changed: changed }));
  assert.equal(result.status, 0); assert.equal(result.signal, null);
  assert.deepEqual(counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(drift, []); assert.deepEqual(changed, []);
}
writeFileSync(join(root, 'serial-receipt.json'), JSON.stringify({ receipts, whole_clause_pass: false }, null, 2));
