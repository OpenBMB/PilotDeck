import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const name = 'startup-native-removal-overlap', authorBase = join(base, 'W6/remediation', name + '-fixed-20261025');
const author = join(authorBase, 'PilotDeck'), redBase = join(base, 'W6/remediation', name + '-red-20261025'), red = join(redBase, 'PilotDeck');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const manifest = join(author, 'candidate-manifest.json'), files = json(manifest).files;
assert.equal(files.length, 869); assert.deepEqual(json(join(red, 'candidate-manifest.json')).files, files);
assert.equal(json(join(authorBase, 'receipt.json')).passed, 1); assert.equal(json(join(redBase, 'receipt.json')).failed, 1);
const delta = files.filter(file => !readFileSync(join(author, file)).equals(readFileSync(join(red, file))));
assert.deepEqual(delta, ['src/cli/createLocalGateway.ts']);
assert.equal(read(join(author, delta[0])).replace('bootResources.ownStartup(runRegistry.markOrphansInterrupted());', 'void runRegistry.markOrphansInterrupted();'), read(join(red, delta[0])));
const original = join(base, 'W4/R03-boundaries-13.log');
const originalPrefix = '# W4_NATIVE_CLEANUP_TRACE ';
const originalTrace = read(original).split('\n').filter(line => line.startsWith(originalPrefix)).map(line => JSON.parse(line.slice(originalPrefix.length)));
assert.ok(originalTrace.some(row => row.order === 253 && row.code === 'ENOTEMPTY' && row.pending.includes('registry.markOrphansInterrupted:119')));
assert.ok(originalTrace.some(row => row.order === 256 && row.event === 'resolve' && row.operation === 'registry.markOrphansInterrupted:119'));
const root = join(base, 'W5/private-startup-native-removal-independent-20261025'), candidate = join(root, 'candidate');
const free = () => { const s = statfsSync(workspace); return s.bavail * s.bsize; };
assert.ok(free() >= 10 * 1024 ** 3); assert.equal(existsSync(root), false);
const preserved = [...files.map(file => join(author, file)), ...files.map(file => join(red, file)), manifest,
  join(red, 'candidate-manifest.json'), join(authorBase, 'receipt.json'), join(redBase, 'receipt.json'),
  join(authorBase, name + '-fixed-20261025.log'), join(redBase, name + '-red-20261025.log'), original]
  .map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file));
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ author, red, candidate, files, delta, borrowed_dependencies: join(workspace, 'node_modules') }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' }; delete env.NODE_OPTIONS;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out', W6_ARTIFACT_ROOT: 'runtime' })) {
  env[key] = join(root, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR;
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=20000', 'tests/nonfrontend-conformance/W6-startup-native-removal-overlap.spec.mjs'];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 30000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(root, 'test.log'); writeFileSync(artifact, log);
const counts = {};
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const prefix = '# W6_NATIVE_REMOVAL_OVERLAP ';
const observations = log.split('\n').filter(line => line.startsWith(prefix)).map(line => JSON.parse(line.slice(prefix.length)));
const drift = files.filter(file => !readFileSync(join(candidate, file)).equals(readFileSync(join(author, file))));
const current_drift = files.filter(file => !existsSync(join(workspace, file)) || !readFileSync(join(workspace, file)).equals(readFileSync(join(candidate, file))));
const author_changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || item.mtime_ms !== statSync(item.file).mtimeMs).map(item => item.file);
const receipt = { run_id: 'W5-W6-STARTUP-NATIVE-REMOVAL-INDEPENDENT-20261025', started_at, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, artifact, candidate: join(root, 'candidate.json'),
  counts, passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)), observations, source_files: files.length, delta, drift, current_drift, author_changed,
  preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })), free_bytes_after: free(),
  boundary: 'One unchanged controlled native startup mkdir/wx lock/rmdir schedule. Candidate-only red removes startup registration,not original full R03 source. Real registry/native rm maxRetries0;fixed dispose drains recovery before root removal. Original R03 native ENOTEMPTY before recovery corroborates mechanism,not full permission replay. No uncontrolled timing,OS crash,cross-process writer,all services/physical resources,build/install/type authority or parent acceptance.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', single_serial_runner: true };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ counts, observations, delta, current_drift, drift, author_changed }));
assert.equal(result.status, 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(observations.map(row => row.event), ['registry.recovery.enter', 'fs.mkdir.runs.waiting', 'gateway.dispose.pending-before-native-mkdir',
  'fs.mkdir.runs.native', 'fs.open.lock.native', 'gateway.dispose.pending-with-native-lock', 'registry.recovery.settled', 'gateway.dispose.resolve', 'fs.rm.root.enter', 'fs.rm.root.resolve']);
assert.deepEqual(drift, []); assert.deepEqual(author_changed, []);
