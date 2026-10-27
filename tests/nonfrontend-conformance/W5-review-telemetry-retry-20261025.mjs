import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const prefix = join(base, 'W6/remediation/telemetry-persist-retry-');
const authorBase = prefix + 'fixed-20261025', author = join(authorBase, 'PilotDeck'), red = prefix + 'red-20261025';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const manifest = join(author, 'candidate-manifest.json'), files = json(manifest).files;
assert.equal(files.length, 6); assert.deepEqual(json(join(red, 'PilotDeck/candidate-manifest.json')).files, files);
const delta = files.filter(file => !readFileSync(join(author, file)).equals(readFileSync(join(red, 'PilotDeck', file))));
assert.deepEqual(delta, ['src/telemetry/sender.ts']);
assert.equal(json(join(authorBase, 'receipt.json')).passed, 2);
assert.equal(json(join(red, 'receipt.json')).passed, 0); assert.equal(json(join(red, 'receipt.json')).failed, 2);
assert.deepEqual(json(join(authorBase, 'types-receipt.json')).diagnostics, []);
const provenance = [manifest, join(authorBase, 'receipt.json'), join(authorBase, 'telemetry-persist-retry-fixed-20261025.log'),
  join(authorBase, 'types-receipt.json'), join(red, 'PilotDeck/candidate-manifest.json'), join(red, 'receipt.json'),
  join(red, 'telemetry-persist-retry-red-20261025.log')];
for (const [name, count] of [['controls', 7], ['response', 3]]) {
  const folder = prefix + name + '-20261025'; assert.equal(json(join(folder, 'receipt.json')).passed, count);
  provenance.push(join(folder, 'receipt.json'), join(folder, 'telemetry-persist-retry-' + name + '-20261025.log'));
}
const preserved = [...files.map(file => join(author, file)), ...files.map(file => join(red, 'PilotDeck', file)), ...provenance]
  .map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
const root = join(base, 'W5/private-telemetry-retry-independent-20261025'), candidate = join(root, 'candidate');
const free = () => { const stat = statfsSync(workspace); return stat.bavail * stat.bsize; };
assert.ok(free() >= 10 * 1024 ** 3); assert.equal(existsSync(root), false); mkdirSync(candidate, { recursive: true });
for (const file of files) { mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file)); }
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
const current_drift = files.filter(file => !readFileSync(join(workspace, file)).equals(readFileSync(join(candidate, file))));
assert.deepEqual(current_drift, ['src/telemetry/sender.ts']);
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ author, candidate, files, delta,
  borrowed_dependencies: join(workspace, 'node_modules') }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0' }; delete env.NODE_OPTIONS;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out', W6_ARTIFACT_ROOT: 'runtime' })) {
  env[key] = join(root, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR;
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', 'tests/nonfrontend-conformance/W6-telemetry-persist-retry.spec.mjs'];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 25000, maxBuffer: 2 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(root, 'test.log'); writeFileSync(artifact, log);
const counts = {}; for (const line of log.split('\n')) {
  const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]);
}
const observations = log.split('\n').filter(line => /^# W6_TELEMETRY_(?:PERSIST|REMOVE)_RETRY /.test(line))
  .map(line => JSON.parse(line.slice(line.indexOf(' {') + 1)));
const drift = files.filter(file => !readFileSync(join(candidate, file)).equals(readFileSync(join(author, file))));
const author_changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || item.mtime_ms !== statSync(item.file).mtimeMs).map(item => item.file);
const receipt = { run_id: 'W5-W6-TELEMETRY-RETRY-INDEPENDENT-20261025', started_at, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal,
  artifact, candidate: join(root, 'candidate.json'), counts, observations, source_files: files.length, delta,
  drift, current_drift, author_changed, preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })),
  author_controls_provenance_only: { shutdown_queue: 7, response_release: 3 }, free_bytes_after: free(), single_serial_runner: true,
  boundary: 'Frozen predecessor sender only. Native EEXIST queue-parent and directory-removal refusal,explicit retry after private repair,closed admission/no additional HTTP,memoized in-flight/success,exact event attempts1/cold restore1. One injected offline fetch call is fixture-only. Later atomic-write sender independently reviewed separately;no synthesized current behavior,outer Gateway retry,first-failure rejection,crash/platform/complete recovery acceptance.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ counts, observations, source_files: files.length, delta, drift, current_drift, author_changed }));
assert.equal(result.status, 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(observations.length, 2); assert.deepEqual(drift, []); assert.deepEqual(author_changed, []);
