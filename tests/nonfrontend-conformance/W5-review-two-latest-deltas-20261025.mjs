import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const [scope, phase] = process.argv.slice(2);
assert.ok(['http-envelope-identity', 'public-host-selection'].includes(scope));
assert.ok(['red', 'fixed', 'controls'].includes(phase));
const http = scope === 'http-envelope-identity';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const authorBase = join(artifacts, 'W6/remediation');
const authorId = scope + '-' + (phase === 'controls' && http ? 'controls3' : phase) + '-20261025';
const authorDir = join(authorBase, authorId), author = join(authorDir, 'PilotDeck');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const authorReceiptPath = join(authorDir, 'receipt.json'), authorReceipt = json(authorReceiptPath);
const manifestPath = authorReceipt.manifest, files = [...json(manifestPath).files];
const target = 'src/composition/' + (http ? 'HttpModuleClient.ts' : 'publicHostRuntimeAdapter.ts');
if (phase !== 'red') assert.ok(readFileSync(join(author, target)).equals(readFileSync(join(workspace, target))));
const fixed = join(authorBase, scope + '-fixed-20261025/PilotDeck');
const red = join(authorBase, scope + '-red-20261025/PilotDeck');
const delta = json(join(fixed, 'candidate-manifest.json')).files.filter(file =>
  !readFileSync(join(fixed, file)).equals(readFileSync(join(red, file))));
assert.deepEqual(delta, [target]);
const supplemental = [];
let tests = phase === 'controls' ? http ? [
  'tests/nonfrontend-conformance/W6-http-binding-snapshot.spec.mjs',
  'tests/nonfrontend-conformance/W6-http-manifest-ownership.spec.mjs',
  'tests/nonfrontend-conformance/W6-http-late-body-fence.spec.mjs',
  'tests/nonfrontend-conformance/W6-http-expired-rejection.spec.mjs',
  'tests/nonfrontend-conformance/W6-http-input-snapshot.spec.mjs',
] : ['tests/nonfrontend-conformance/W6-public-host-native-wire.spec.mjs',
  'tests/nonfrontend-conformance/W5-public-host-selection-receiver-20261025.spec.mjs']
  : ['tests/nonfrontend-conformance/W6-' + scope + '.spec.mjs'];
if (phase === 'controls' && http) {
  const file = 'tests/nonfrontend-conformance/W6-http-expired-rejection.spec.mjs';
  assert.ok(!files.includes(file));
  supplemental.push({ file, source: join(authorBase, 'http-expired-rejection-fixed-20261025/PilotDeck', file),
    role: 'Unchanged previously frozen deadline fixture executed against latest identity client' });
}
if (phase === 'controls' && !http) supplemental.push({ file: tests[1], source: join(workspace, tests[1]),
  role: 'New W5 receiver/input/default-selection control against exact frozen host candidate' });
const pattern = phase === 'controls' && http ? '^HTTP (held discovery|required methods|manifest cache detaches|parsed response after elapsed|(?:discovery|post) rejection.*expired=true|response correlation)' : undefined;
const expected = phase === 'red' ? { tests: 3, pass: 0, fail: 3, cancelled: 0, skipped: 0 }
  : phase === 'fixed' ? { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 }
  : http ? { tests: 10, pass: 10, fail: 0, cancelled: 0, skipped: 0 }
  : { tests: 4, pass: 4, fail: 0, cancelled: 0, skipped: 0 };
const free = () => { const disk = statfsSync(workspace); return disk.bavail * disk.bsize; };
assert.ok(free() >= 10 * 1024 ** 3);
const root = join(artifacts, 'W5/two-latest-deltas-' + scope + '-' + phase), candidate = join(root, 'candidate');
assert.equal(existsSync(root), false);
const provenance = [...files.map(file => join(author, file)), manifestPath, authorReceiptPath, authorReceipt.log,
  ...json(join(fixed, 'candidate-manifest.json')).files.map(file => join(fixed, file)),
  ...json(join(red, 'candidate-manifest.json')).files.map(file => join(red, file)),
  join(fixed, 'candidate-manifest.json'), join(red, 'candidate-manifest.json'),
  ...supplemental.map(item => item.source)];
const preserved = [...new Set(provenance)].map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..') && !/^(ui|apps)\//.test(file));
  mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file));
}
for (const item of supplemental) {
  assert.ok(!files.includes(item.file)); files.push(item.file);
  mkdirSync(dirname(join(candidate, item.file)), { recursive: true }); copyFileSync(item.source, join(candidate, item.file));
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
const candidatePath = join(root, 'candidate.json');
writeFileSync(candidatePath, JSON.stringify({ author, candidate, files, target, delta, supplemental, tests }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' };
delete env.NODE_OPTIONS;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out',
  XDG_CONFIG_HOME: 'config', XDG_CACHE_HOME: 'cache', XDG_DATA_HOME: 'data', W6_ARTIFACT_ROOT: 'runtime' })) {
  env[key] = join(root, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR; env.W5_ARTIFACT_ROOT = env.W6_ARTIFACT_ROOT;
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=20000',
  ...(pattern ? ['--test-name-pattern=' + pattern] : []), ...tests];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(root, 'test.log'); writeFileSync(artifact, log);
const counts = {};
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const drift = files.filter(file => { const source = supplemental.find(item => item.file === file)?.source ?? join(author, file);
  return !readFileSync(join(candidate, file)).equals(readFileSync(source)); });
const current_drift = files.filter(file => !existsSync(join(workspace, file)) || !readFileSync(join(candidate, file)).equals(readFileSync(join(workspace, file))));
const author_changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || item.mtime_ms !== statSync(item.file).mtimeMs).map(item => item.file);
const receipt = { run_id: 'W5-TWO-LATEST-DELTAS-' + scope.toUpperCase() + '-' + phase.toUpperCase() + '-20261025',
  scope, phase, started_at, finished_at: new Date().toISOString(), command: [process.execPath, ...args], cwd: candidate,
  exit_code: result.status, signal: result.signal, error: result.error?.message, artifact, candidate: candidatePath,
  author_receipt: authorReceiptPath, target, delta, source_files: files.length, supplemental,
  counts, expected, passing: log.split('\n').filter(line => /^ok \d+ - /.test(line) && !line.includes('# SKIP')),
  failing: log.split('\n').filter(line => /^not ok \d+ - /.test(line)),
  diagnostics: log.split('\n').filter(line => /^# W[56]_/.test(line)), drift, current_drift,
  target_current_equal: readFileSync(join(candidate, target)).equals(readFileSync(join(workspace, target))), author_changed,
  preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })),
  free_bytes_after: free(), single_serial_runner: true, whole_clause_pass: false, parent_acceptance: 0,
  windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ scope, phase, counts, source_files: files.length, target_current_equal: receipt.target_current_equal,
  delta, current_drift, drift, author_changed, artifact }));
assert.equal(result.status, phase === 'red' ? 1 : 0); assert.equal(result.signal, null);
assert.deepEqual(counts, expected); assert.deepEqual(drift, []); assert.deepEqual(author_changed, []);
assert.ok(free() >= 10 * 1024 ** 3);
