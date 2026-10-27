import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const authorBase = join(base, 'W6/remediation/sdk-normal-mcp-disposal-fixture2-20261025');
const author = join(authorBase, 'PilotDeck'), manifest = join(author, 'candidate-manifest.json');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const files = json(manifest).files;
assert.equal(files.length, 16); assert.equal(json(join(authorBase, 'receipt.json')).passed, 3);
const original = join(base, 'W6/remediation/sdk-normal-mcp-disposal-20261025');
const originalFiles = json(join(original, 'PilotDeck/candidate-manifest.json')).files;
assert.deepEqual(originalFiles, files);
const delta = files.filter(file => !readFileSync(join(original, 'PilotDeck', file)).equals(readFileSync(join(author, file))));
assert.deepEqual(delta, ['tests/nonfrontend-conformance/W6-sdk-normal-mcp-disposal.spec.mjs']);
const root = join(base, 'W5/private-sdk-normal-mcp-disposal-independent-20261025'), candidate = join(root, 'candidate');
const free = () => { const s = statfsSync(workspace); return s.bavail * s.bsize; };
assert.ok(free() >= 10 * 1024 ** 3); assert.equal(existsSync(root), false);
const preserved = [...files.map(file => join(author, file)), ...files.map(file => join(original, 'PilotDeck', file)),
  manifest, join(original, 'PilotDeck/candidate-manifest.json'), join(authorBase, 'receipt.json'), join(original, 'receipt.json'),
  join(authorBase, 'sdk-normal-mcp-disposal-fixture2-20261025.log'), join(original, 'sdk-normal-mcp-disposal-20261025.log')]
  .map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file));
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ author, candidate, files, fixture_only_delta: delta, borrowed_dependencies: join(workspace, 'node_modules') }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' };
delete env.NODE_OPTIONS;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out', W6_ARTIFACT_ROOT: 'runtime' })) {
  env[key] = join(root, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR;
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', 'tests/nonfrontend-conformance/W6-sdk-normal-mcp-disposal.spec.mjs'];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 25000, maxBuffer: 2 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(root, 'test.log'); writeFileSync(artifact, log);
const counts = {};
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const prefix = '# W6_SDK_NORMAL_MCP_DISPOSAL ';
const observations = log.split('\n').filter(line => line.startsWith(prefix)).map(line => JSON.parse(line.slice(prefix.length)));
const drift = files.filter(file => !readFileSync(join(candidate, file)).equals(readFileSync(join(author, file))));
const current_drift = files.filter(file => !existsSync(join(workspace, file)) || !readFileSync(join(workspace, file)).equals(readFileSync(join(candidate, file))));
const author_changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || item.mtime_ms !== statSync(item.file).mtimeMs).map(item => item.file);
const receipt = { run_id: 'W5-W6-SDK-NORMAL-MCP-DISPOSAL-INDEPENDENT-20261025', started_at, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, artifact, candidate: join(root, 'candidate.json'),
  counts, passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)), observations, source_files: files.length,
  fixture_only_delta: delta, drift, current_drift, author_changed,
  preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })), free_bytes_after: free(),
  boundary: 'Three unchanged frozen normal concurrent cleanup schedules with native localhost MCP endpoints and injected transport. Success releases3 owned listeners;sync refusal retains third until fixture cleanup;async postclose refusal releases3 but rejects. Shared repeated disposal and exact aggregate Error identities,borrowed endpoint retained,late configuration refused. No initialization reverse-order,physical transport release,automatic retry,provider effect,installed-package or full lifecycle/type authority.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', single_serial_runner: true };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ counts, observations, drift, current_drift, author_changed }));
assert.equal(result.status, 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(observations.map(row => row.mode), ['success', 'sync-refusal', 'async-refusal']);
assert.deepEqual(observations.map(row => row.releasedListeners), [3, 2, 3]);
assert.deepEqual(drift, []); assert.deepEqual(author_changed, []);
