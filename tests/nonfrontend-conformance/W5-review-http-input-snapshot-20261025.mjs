import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const authorBase = join(artifacts, 'W6/remediation/http-input-snapshot-fixed-20261025');
const author = join(authorBase, 'PilotDeck'), authorManifest = join(author, 'candidate-manifest.json');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const files = json(authorManifest).files;
const redBase = join(artifacts, 'W6/remediation/http-input-snapshot-red-20261025'), red = join(redBase, 'PilotDeck');
const redFiles = json(join(red, 'candidate-manifest.json')).files;
assert.deepEqual(files, redFiles);
const delta = files.filter(file => !readFileSync(join(red, file)).equals(readFileSync(join(author, file))));
assert.deepEqual(delta, ['src/composition/HttpModuleClient.ts']);
const root = join(artifacts, 'W5/private-http-input-snapshot-20261025'), candidate = join(root, 'candidate');
const free = () => { const s = statfsSync(workspace); return s.bavail * s.bsize; };
const beforeFree = free(); assert.ok(beforeFree >= 10 * 1024 ** 3); assert.equal(existsSync(root), false);
const controls = join(artifacts, 'W6/remediation/http-input-snapshot-controls-20261025');
const schemaBase = join(artifacts, 'W6/remediation/module-response-schema-fixed-20261025');
const preserved = [...files.map(file => join(author, file)), ...redFiles.map(file => join(red, file)),
  authorManifest, join(red, 'candidate-manifest.json'), join(authorBase, 'receipt.json'),
  join(authorBase, 'http-input-snapshot-fixed-20261025.log'), join(redBase, 'receipt.json'),
  join(redBase, 'http-input-snapshot-red-20261025.log'), join(controls, 'receipt.json'),
  join(controls, 'http-input-snapshot-controls-20261025.log'), join(schemaBase, 'receipt.json'),
  join(schemaBase, 'module-response-schema-fixed-20261025.log')].map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
assert.equal(json(join(redBase, 'receipt.json')).passed, 0); assert.equal(json(join(redBase, 'receipt.json')).failed, 3);
assert.equal(json(join(controls, 'receipt.json')).passed, 27);
mkdirSync(candidate, { recursive: true });
for (const file of files) { assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file)); }
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
const candidatePath = join(root, 'candidate.json');
writeFileSync(candidatePath, JSON.stringify({ author, candidate, files, red, red_green_delta: delta, whole_clause_pass: false }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' };
delete env.NODE_OPTIONS;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out',
  XDG_CONFIG_HOME: 'config', XDG_CACHE_HOME: 'cache', XDG_DATA_HOME: 'data', W6_ARTIFACT_ROOT: 'runtime' })) {
  env[key] = join(root, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR; env.W5_ARTIFACT_ROOT = env.W6_ARTIFACT_ROOT;
assert.ok(free() >= 10 * 1024 ** 3);
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=20000',
  'tests/nonfrontend-conformance/W6-http-input-snapshot.spec.mjs'];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
const execution = { started_at, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal,
  command: [process.execPath, ...args], cwd: candidate };
const artifact = join(root, 'test.log'), log = (result.stdout ?? '') + (result.stderr ?? '');
writeFileSync(artifact, log); writeFileSync(join(root, 'execution.json'), JSON.stringify(execution, null, 2));
const counts = {};
for (const line of log.split('\n')) { const m = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (m) counts[m[1]] = Number(m[2]); }
const drift = files.filter(file => !readFileSync(join(author, file)).equals(readFileSync(join(candidate, file))));
const currentDrift = files.filter(file => !existsSync(join(workspace, file)) || !readFileSync(join(workspace, file)).equals(readFileSync(join(candidate, file))));
const changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || statSync(item.file).mtimeMs !== item.mtime_ms).map(item => item.file);
const receipt = { ...execution, run_id: 'W5-W6-HTTP-INPUT-SNAPSHOT-INDEPENDENT-20261025', artifact, candidate: candidatePath,
  source_files: files.length, red_green_delta: delta, counts, passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)),
  drift, current_drift: currentDrift, author_changed: changed,
  preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })),
  free_bytes_before: beforeFree, free_bytes_after: free(), single_serial_runner: true, tsx_cache_disabled: true,
  classification: 'INDEPENDENT_BOUNDED_HTTP_ADMITTED_INPUT_SNAPSHOT', whole_clause_pass: false, parent_acceptance: 0,
  control_boundary: 'Only three delegated original assertions executed.27 author controls and original four schema disagreements preserved,not rerun or accepted as whole protocol.',
  dependency_boundary: 'Shared unfrozen dependencies;two native private loopback cases and one controlled-fetch case;no remote effect.',
  windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ counts, exit_code: result.status, source_files: files.length, drift, current_drift: currentDrift, author_changed: changed, red_green_delta: delta }));
assert.equal(result.status, 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(drift, []); assert.deepEqual(changed, []);
