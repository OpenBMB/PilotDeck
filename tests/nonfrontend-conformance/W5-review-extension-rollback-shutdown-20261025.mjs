import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const authorBase = join(base, 'W6/remediation/extension-rollback-shutdown-fixture2-20261025');
const initialBase = join(base, 'W6/remediation/extension-rollback-shutdown-20261025');
const controlsBase = join(base, 'W6/remediation/extension-stage-retention-controls-20261025');
const author = join(authorBase, 'PilotDeck'), initial = join(initialBase, 'PilotDeck'), controls = join(controlsBase, 'PilotDeck');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const manifest = join(author, 'candidate-manifest.json'), files = json(manifest).files;
const fixture = 'tests/nonfrontend-conformance/W6-extension-rollback-shutdown.spec.mjs';
assert.equal(json(join(authorBase, 'receipt.json')).passed, 2);
assert.equal(json(join(initialBase, 'receipt.json')).passed, 1);
assert.equal(json(join(initialBase, 'receipt.json')).failed, 1);
assert.equal(json(join(controlsBase, 'receipt.json')).passed, 42);
assert.deepEqual(json(join(initial, 'candidate-manifest.json')).files, files);
const initialDelta = files.filter(file => !readFileSync(join(author, file)).equals(readFileSync(join(initial, file))));
assert.deepEqual(initialDelta, [fixture]);
const corrected = read(join(initial, fixture))
  .replace('      assert.equal(cleanup.ok, !refuseCleanup);\n      if (refuseCleanup) assert.ok(contains(cleanup.error, cleanupFailure));',
    "      assert.equal(cleanup.ok, true, 'direct cleanup disposes published runtimes,not the failed reload candidate');")
  .replace('          cleanupErrorIdentity: refuseCleanup ? contains(cleanup.error, cleanupFailure) : null },',
    '          failedCandidateRecoveryClaimed: false },');
assert.equal(corrected, read(join(author, fixture)));
const controlFiles = json(join(controls, 'candidate-manifest.json')).files;
const controlComparison = {
  common: files.filter(file => controlFiles.includes(file)).length,
  changed: files.filter(file => controlFiles.includes(file) && !readFileSync(join(author, file)).equals(readFileSync(join(controls, file)))),
  added: files.filter(file => !controlFiles.includes(file)), removed: controlFiles.filter(file => !files.includes(file)),
};
assert.deepEqual(controlComparison.changed, []);
const root = join(base, 'W5/private-extension-rollback-shutdown-independent-20261025'), candidate = join(root, 'candidate');
const free = () => { const s = statfsSync(workspace); return s.bavail * s.bsize; };
assert.ok(free() >= 10 * 1024 ** 3); assert.equal(existsSync(root), false);
const provenance = [manifest, join(authorBase, 'receipt.json'), join(authorBase, 'extension-rollback-shutdown-fixture2-20261025.log'),
  join(initial, 'candidate-manifest.json'), join(initialBase, 'receipt.json'), join(initialBase, 'extension-rollback-shutdown-20261025.log'),
  join(initial, fixture), join(controls, 'candidate-manifest.json'), join(controlsBase, 'receipt.json'),
  join(controlsBase, 'extension-stage-retention-controls-20261025.log')];
for (const refusal of [false, true]) provenance.push(join(authorBase, 'runtime/rollback-shutdown-' + refusal + '/evidence.json'));
const preserved = [...new Set([...files.map(file => join(author, file)), ...provenance])]
  .map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  assert.ok(!file.startsWith('ui/') && !file.startsWith('apps/'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file));
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ author, candidate, files, initialDelta, controlComparison,
  borrowed_dependencies: join(workspace, 'node_modules') }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' };
delete env.NODE_OPTIONS;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out', W6_ARTIFACT_ROOT: 'runtime', XDG_CONFIG_HOME: 'xdg-config', XDG_CACHE_HOME: 'xdg-cache', XDG_DATA_HOME: 'xdg-data' })) {
  env[key] = join(root, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR;
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', fixture];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 40000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(root, 'test.log'); writeFileSync(artifact, log);
const counts = {}; for (const line of log.split('\n')) {
  const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]);
}
const evidence_paths = [false, true].map(refusal => join(env.W6_ARTIFACT_ROOT, 'rollback-shutdown-' + refusal + '/evidence.json'));
const evidence = evidence_paths.map(file => existsSync(file) ? json(file) : null);
const drift = files.filter(file => !readFileSync(join(candidate, file)).equals(readFileSync(join(author, file))));
const current_drift = files.filter(file => !existsSync(join(workspace, file)) || !readFileSync(join(workspace, file)).equals(readFileSync(join(candidate, file))));
const author_changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || item.mtime_ms !== statSync(item.file).mtimeMs).map(item => item.file);
const receipt = { run_id: 'W5-W6-EXTENSION-ROLLBACK-SHUTDOWN-INDEPENDENT-20261025', started_at, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, artifact, candidate: join(root, 'candidate.json'),
  counts, passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)), evidence_paths, evidence,
  source_files: files.length, initial_fixture_only_delta: initialDelta, controlComparison, controls_rerun: false,
  drift, current_drift, author_changed, preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })),
  free_bytes_after: free(), single_serial_runner: true, whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED',
  boundary: 'Only fixture2 two unchanged actual local Gateway held-rollback/shutdown schedules. Duplicate local provider construction and controlled cleanup refusal;42 author controls reused by common frozen input equality. Product shutdown rejects and retains published dependencies. Separate direct fixture disposal releases published runtimes but does not recover/reforce failed candidate cleanup. No provider business calls,remote work,plugin contribution generation,session-router rebinding,arbitrary overlap or whole lifecycle acceptance.' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ counts, source_files: files.length, controlComparison, drift, current_drift, author_changed, evidence }));
assert.equal(result.status, 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
for (const [index, item] of evidence.entries()) {
  assert.equal(item.refuseCleanup, index === 1);
  assert.deepEqual(item.beforeRelease, { reloadSettled: false, closeSettled: false, repeatedSettled: false,
    oldState: 'active', otherState: 'active', publishedProviderDisposals: 0, admissionRefused: true });
  assert.deepEqual(item.productResult, { oldState: 'active', otherState: 'active', publishedProviderDisposals: 0,
    originalRefreshIdentity: true, cleanupErrorIdentity: index === 1 ? true : null, repeatedErrorIdentity: true, laterErrorIdentity: true });
  assert.equal(item.builds, 3); assert.equal(item.modelCalls, 0);
  assert.deepEqual(item.fixtureCleanup, { separateFromProductShutdown: true, ok: true, oldState: 'disposed', otherState: 'disposed', failedCandidateRecoveryClaimed: false });
}
assert.deepEqual(drift, []); assert.deepEqual(author_changed, []);
