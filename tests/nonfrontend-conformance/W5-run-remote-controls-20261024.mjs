import assert from 'node:assert/strict';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statfsSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join } from 'node:path';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const capacity = process.argv[2] === 'claim-capacity';
const applyInput = process.argv[2] === 'ao-apply-input';
const retiredBinding = process.argv[2] === 'ao-retired-binding';
const pendingClaim = process.argv[2] === 'pending-claim-drain';
const deliveryDrain = process.argv[2] === 'delivery-drain';
const createTelemetry = process.argv[2] === 'create-telemetry';
const createInput = process.argv[2] === 'create-input';
const managerUpdate = process.argv[2] === 'manager-update-input';
const stopInput = process.argv[2] === 'stop-input';
assert.ok(process.argv[2] === undefined || capacity || applyInput || retiredBinding || pendingClaim || deliveryDrain || createTelemetry || createInput || managerUpdate || stopInput);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/'
  + (stopInput ? 'cron-stop-input-20261024' : managerUpdate ? 'cron-manager-update-input-20261024-b' : createInput ? 'cron-create-input-20261024' : createTelemetry ? 'cron-create-telemetry-20261024-b' : deliveryDrain ? 'cron-delivery-drain-20261024-b' : pendingClaim ? 'cron-pending-claim-drain-20261024-c' : retiredBinding ? 'ao-retired-binding-20261024' : applyInput ? 'ao-apply-input-20261024-b' : capacity ? 'cron-claim-capacity-20261024' : 'cron-remote-controls-20261024-d');
assert.equal(existsSync(root), false);
const disk = statfsSync(source), available = disk.bavail * disk.bsize;
assert.ok(available >= 10 * 1024 ** 3);
const prior = JSON.parse(readFileSync('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-live-owner-20261024/candidate-v3.json'));
const test = stopInput ? 'tests/nonfrontend-conformance/W5-cron-stop-input-20261024.spec.ts'
  : managerUpdate ? 'tests/nonfrontend-conformance/W5-cron-manager-update-input-20261024.spec.ts'
  : createInput ? 'tests/nonfrontend-conformance/W5-cron-create-input-20261024.spec.ts'
  : createTelemetry ? 'tests/nonfrontend-conformance/W5-cron-create-telemetry-20261024.spec.ts'
  : deliveryDrain ? 'tests/nonfrontend-conformance/W5-cron-delivery-drain-20261024.spec.ts'
  : pendingClaim ? 'tests/nonfrontend-conformance/W5-cron-pending-claim-drain-20261024.spec.ts'
  : retiredBinding ? 'tests/nonfrontend-conformance/W5-ao-retired-binding-20261024.spec.ts'
  : applyInput ? 'tests/nonfrontend-conformance/W5-ao-apply-input-20261024.spec.ts'
  : capacity ? 'tests/nonfrontend-conformance/W5-cron-claim-capacity-20261024.spec.ts'
  : 'tests/nonfrontend-conformance/W5-cron-remote-controls-20261024.spec.ts';
const fallback = applyInput || retiredBinding ? JSON.parse(readFileSync('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3520-fallback-713-a/candidate.json')).files : [];
const files = [...new Set([...prior.files, ...fallback, test])].sort();
const candidate = join(root, 'candidate');
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  copyFileSync(join(source, file), join(candidate, file));
}
symlinkSync(join(source, 'node_modules'), join(candidate, 'node_modules'));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
  W5_ARTIFACT_ROOT: join(root, 'storage'), TMPDIR: join(root, 'tmp'),
  PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS;
env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W5_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ source, candidate, files, tests: [test],
  available_bytes: available, dependency_boundary: 'node_modules borrowed read-only; dependency bytes not frozen',
  whole_clause_pass: false }, null, 2) + '\n');
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', test];
const started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? '');
writeFileSync(join(root, 'test.log'), log);
const counts = {};
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const drift = files.filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(candidate, file))));
const receipt = { run_id: stopInput ? 'W5-CRON-STOP-INPUT-20261024' : managerUpdate ? 'W5-CRON-MANAGER-UPDATE-INPUT-20261024-b' : createInput ? 'W5-CRON-CREATE-INPUT-20261024' : createTelemetry ? 'W5-CRON-CREATE-TELEMETRY-20261024' : deliveryDrain ? 'W5-CRON-DELIVERY-DRAIN-20261024' : pendingClaim ? 'W5-CRON-PENDING-CLAIM-DRAIN-20261024' : retiredBinding ? 'W5-AO-RETIRED-BINDING-20261024' : applyInput ? 'W5-AO-APPLY-INPUT-20261024' : capacity ? 'W5-CRON-CLAIM-CAPACITY-20261024' : 'W5-CRON-REMOTE-CONTROLS-20261024', started_at: started,
  finished_at: new Date().toISOString(), command: [process.execPath, ...args], cwd: candidate,
  exit_code: result.status, signal: result.signal, counts, drift, source_files: files.length,
  env_overrides: Object.fromEntries(['TSX_DISABLE_CACHE', 'PILOTDECK_TELEMETRY_ENABLED', 'W5_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR'].map(key => [key, env[key]])),
  artifact: join(root, 'test.log'), candidate: join(root, 'candidate.json'),
  node: process.version, platform: process.platform, arch: process.arch,
  classification: capacity ? 'AUTHOR_EXECUTED_CAPACITY_ASSERTION' : 'AUTHOR_EXECUTED_BOUNDED_CHARACTERIZATION', whole_clause_pass: false,
  windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log(log); console.log(JSON.stringify(receipt));
assert.equal(result.status, capacity || applyInput || createTelemetry || createInput || managerUpdate || stopInput ? 1 : 0);
assert.deepEqual(counts, { tests: stopInput ? 3 : managerUpdate ? 2 : createInput ? 3 : pendingClaim || deliveryDrain ? 2 : applyInput ? 3 : 1, pass: stopInput ? 1 : managerUpdate || createInput ? 0 : pendingClaim || deliveryDrain ? 2 : applyInput ? 1 : capacity || createTelemetry ? 0 : 1, fail: stopInput ? 2 : managerUpdate ? 2 : createInput ? 3 : applyInput ? 2 : capacity || createTelemetry ? 1 : 0, cancelled: 0, skipped: 0 });
assert.deepEqual(drift, []);
