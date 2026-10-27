import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const mode = process.argv[2]; assert.ok(['persist-retry', 'atomic-persist', 'sdk-stop-transport-failure', 'sdk-initialization-close-reentry'].includes(mode));
const sdk = mode.startsWith('sdk-');
const reentry = mode === 'sdk-initialization-close-reentry';
const expectedTests = reentry ? 1 : 2;
const stem = sdk ? mode : 'telemetry-' + mode;
const changedSource = sdk ? 'packages/sdk/src/client.ts' : 'src/telemetry/sender.ts';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const authorBase = join(artifacts, 'W6/remediation', stem + '-fixed-20261025');
const redBase = join(artifacts, 'W6/remediation', stem + '-red-20261025');
const controls = join(artifacts, 'W6/remediation', stem + '-controls-20261025');
const author = join(authorBase, 'PilotDeck'), red = join(redBase, 'PilotDeck');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const manifest = join(author, 'candidate-manifest.json'), redManifest = join(red, 'candidate-manifest.json');
const files = json(manifest).files;
assert.deepEqual(json(redManifest).files, files);
const delta = files.filter(file => !readFileSync(join(author, file)).equals(readFileSync(join(red, file))));
assert.deepEqual(delta, [changedSource]);
assert.equal(json(join(redBase, 'receipt.json')).failed, expectedTests);
const controlReceipt = json(join(controls, 'receipt.json'));
assert.equal(controlReceipt.passed, reentry ? 43 : sdk ? 41 : mode === 'persist-retry' ? 7 : 12);
const root = join(artifacts, 'W5/private-' + stem + '-20261025'), candidate = join(root, 'candidate');
assert.equal(existsSync(root), false);
const free = () => { const s = statfsSync(workspace); return s.bavail * s.bsize; };
const available = free(); assert.ok(available >= 10 * 1024 ** 3);
const preserved = [...files.map(file => join(author, file)), ...files.map(file => join(red, file)), manifest, redManifest,
  ...[authorBase, redBase, controls].flatMap(folder => [join(folder, 'receipt.json'), join(folder, folder.split('/').at(-1) + '.log')])]
  .map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file));
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
const candidatePath = join(root, 'candidate.json');
writeFileSync(candidatePath, JSON.stringify({ author, red, candidate, files, red_green_delta: delta, whole_clause_pass: false }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' };
delete env.NODE_OPTIONS;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out',
  XDG_CONFIG_HOME: 'config', XDG_CACHE_HOME: 'cache', XDG_DATA_HOME: 'data', W6_ARTIFACT_ROOT: 'runtime' })) {
  env[key] = join(root, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR; env.W5_ARTIFACT_ROOT = env.W6_ARTIFACT_ROOT;
const testFile = 'tests/nonfrontend-conformance/W6-' + stem + '.spec.mjs';
assert.ok(files.includes(testFile)); assert.ok(free() >= 10 * 1024 ** 3);
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=20000', testFile];
const execution = { started_at: new Date().toISOString(), command: [process.execPath, ...args], cwd: candidate };
writeFileSync(join(root, 'execution-request.json'), JSON.stringify({ ...execution, env: Object.fromEntries(
  ['NODE_OPTIONS', 'TSX_DISABLE_CACHE', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR', 'W6_ARTIFACT_ROOT', 'PILOTDECK_TELEMETRY_ENABLED', 'PILOTDECK_TELEMETRY_DISABLED'].map(key => [key, env[key] ?? null])),
  free_bytes: free(), single_serial_runner: true }, null, 2));
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(root, 'test.log');
writeFileSync(artifact, log);
const counts = {};
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const drift = files.filter(file => !readFileSync(join(candidate, file)).equals(readFileSync(join(author, file))));
const currentDrift = files.filter(file => !existsSync(join(workspace, file)) || !readFileSync(join(workspace, file)).equals(readFileSync(join(candidate, file))));
const changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || item.mtime_ms !== statSync(item.file).mtimeMs).map(item => item.file);
const receipt = { ...execution, finished_at: new Date().toISOString(), run_id: 'W5-W6-' + stem.toUpperCase() + '-INDEPENDENT-20261025',
  exit_code: result.status, signal: result.signal, artifact, candidate: candidatePath, source_files: files.length,
  red_green_delta: delta, counts, passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)), drift, current_drift: currentDrift,
  author_changed: changed, preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })),
  author_controls_provenance_only: controlReceipt.passed, free_bytes_before: available, free_bytes_after: free(),
  single_serial_runner: true, tsx_cache_disabled: true, classification: 'INDEPENDENT_BOUNDED_' + stem.toUpperCase().replaceAll('-', '_'),
  boundary: reentry
    ? 'One unchanged frozen regression;thinking initialization refusal triggers synchronous AbortSignal asyncDispose reentry. Reading,reentrant and repeated disposal join published rollback while real owned MCP close is held. Original initialization error and reverse cleanup retained,transport close1,borrowed406,submits0. No all callback schedules,normal disposal ordering,physical transport release or full lifecycle acceptance.'
    : sdk
    ? 'Two unchanged frozen regressions hold real owned MCP cleanup while injected transport.close throws. Abort joins drain before exact rejection;manually invoked captured12345ms deadline callback retains primary timeout and asyncDispose joins cleanup. No real deadline timing,transport physical release,one transport close across distinct stop APIs,remote effect or whole lifecycle acceptance.'
    : 'Two original frozen regression assertions only;file bytes/mtime of author/red sources and receipts/logs retained. Injected fetch does not perform HTTP. Native file faults are controlled,not real full disk/installed permissions. No fsync,OS crash,multiwriter,outer Gateway retry or full lifecycle acceptance.',
  dependency_boundary: 'Frozen selected runtime closure with shared read-only node_modules;no build or type-check rerun. Author strict/control receipts are provenance only;generated SDK inputs do not certify generator or shared type authority.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ mode, counts, exit_code: result.status, delta, drift, current_drift: currentDrift, author_changed: changed, free_bytes: free() }));
assert.equal(result.status, 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: expectedTests, pass: expectedTests, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(drift, []); assert.deepEqual(changed, []);
