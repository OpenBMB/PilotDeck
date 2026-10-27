import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const authorBase = join(artifacts, 'W6/remediation/dialog-store-process-20261025');
const author = join(authorBase, 'PilotDeck'), manifest = join(author, 'candidate-manifest.json');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const files = json(manifest).files; assert.equal(files.length, 7);
const authorReceipt = json(join(authorBase, 'receipt.json')); assert.equal(authorReceipt.exit, 0); assert.equal(authorReceipt.passed, 1);
const root = join(artifacts, 'W5/private-dialog-store-process-20261025'), candidate = join(root, 'candidate');
const free = () => { const s = statfsSync(workspace); return s.bavail * s.bsize; };
const freeBefore = free(); assert.ok(freeBefore >= 10 * 1024 ** 3); assert.equal(existsSync(root), false);
const preserved = [...files.map(file => join(author, file)), manifest, join(authorBase, 'receipt.json'),
  join(authorBase, 'dialog-store-process-20261025.log'), join(authorBase, 'runtime/evidence.json')]
  .map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file));
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
const candidatePath = join(root, 'candidate.json');
writeFileSync(candidatePath, JSON.stringify({ author, candidate, files, production_delta: [], dependency_scope: json(manifest).boundary, whole_clause_pass: false }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' }; delete env.NODE_OPTIONS;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out',
  XDG_CONFIG_HOME: 'config', XDG_CACHE_HOME: 'cache', XDG_DATA_HOME: 'data', W6_ARTIFACT_ROOT: 'runtime' })) {
  env[key] = join(root, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR; env.W5_ARTIFACT_ROOT = env.W6_ARTIFACT_ROOT;
assert.ok(free() >= 10 * 1024 ** 3);
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', 'tests/nonfrontend-conformance/W6-dialog-store-process.spec.mjs'];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 30000, maxBuffer: 2 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(root, 'test.log'); writeFileSync(artifact, log);
const counts = {};
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const drift = files.filter(file => !readFileSync(join(author, file)).equals(readFileSync(join(candidate, file))));
const currentDrift = files.filter(file => !existsSync(join(workspace, file)) || !readFileSync(join(workspace, file)).equals(readFileSync(join(candidate, file))));
const changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || statSync(item.file).mtimeMs !== item.mtime_ms).map(item => item.file);
const observationPath = join(root, 'runtime/evidence.json');
const observed = existsSync(observationPath) ? json(observationPath) : undefined;
const receipt = { run_id: 'W5-W6-DIALOG-STORE-PROCESS-INDEPENDENT-20261025', started_at, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, artifact, candidate: candidatePath,
  counts, drift, current_drift: currentDrift, author_changed: changed, source_files: files.length, observationPath, observed,
  preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })),
  free_bytes_before: freeBefore, free_bytes_after: free(), single_serial_runner: true, windows: 'USER_EXCLUDED_NOT_TESTED',
  production_edits: [], whole_clause_pass: false, parent_acceptance: 0,
  classification: 'INDEPENDENT_BOUNDED_NATIVE_DIALOG_STORE_TWO_PROCESSES',
  limits: 'Seven selected frozen inputs;type-only dependencies not compiled,tsx/runtime dependencies borrowed. Actual local process/store lease and answer sharing with common controlled clock only. No two live Gateway AgentLoops/native tool-Promise takeover,SIGKILL,stale lock reclaim,fsync/power-loss,networkFS,remote service or all pending-to-terminal recovery. Existing author27 controls reused as provenance only,not rerun.' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ counts, exit_code: result.status, sources: files.length, drift, current_drift: currentDrift, author_changed: changed, pids: observed?.pids, workersExited: observed?.workersExited }));
assert.equal(result.status, 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(drift, []); assert.deepEqual(changed, []); assert.equal(observed.workersExited, true);
assert.equal(new Set([observed.parent, ...observed.pids]).size, 3);
assert.equal(observed.claims.filter(row => row.claimed).length, 1);
assert.equal(observed.answers.filter(Boolean).length, 1);
