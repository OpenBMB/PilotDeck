import assert from 'node:assert/strict';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statfsSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join } from 'node:path';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const repair = process.argv[2] === 'repair';
const lifecycle = process.argv[2] === 'lifecycle';
const concurrentQueue = process.argv[2] === 'concurrent-queue';
const bodyRead = process.argv[2] === 'body-read';
const partialRetry = process.argv[2] === 'partial-retry';
const missingPlan = process.argv[2] === 'missing-plan';
assert.ok(process.argv[2] === undefined || repair || lifecycle || concurrentQueue || bodyRead || partialRetry || missingPlan);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/'
  + (missingPlan ? 'ao-plan-missing-ack-20261024' : partialRetry ? 'ao-plan-partial-retry-20261024' : bodyRead ? 'ao-plan-body-read-20261024' : concurrentQueue ? 'ao-plan-concurrent-queue-20261024' : lifecycle ? 'ao-plan-lifecycle-20261024' : repair ? 'ao-plan-service-repair-20261024' : 'ao-plan-service-20261024-b');
assert.equal(existsSync(join(root, 'candidate')), false);
if (!repair) assert.equal(existsSync(root), false);
const disk = statfsSync(source); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const test = lifecycle || concurrentQueue || bodyRead || partialRetry || missingPlan ? 'tests/nonfrontend-conformance/W5-ao-plan-lifecycle-20261024.spec.ts'
  : 'tests/nonfrontend-conformance/W5-ao-plan-service-20261024.spec.ts';
const prior = JSON.parse(readFileSync('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3520-fallback-713-a/candidate.json'));
const files = [...new Set([...prior.files, test])].sort(), candidate = join(root, 'candidate');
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
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W5_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ source, candidate, files, tests: [test],
  dependency_boundary: 'node_modules borrowed read-only; dependency bytes not frozen', whole_clause_pass: false }, null, 2));
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000',
  ...(missingPlan ? ['--test-name-pattern=refuses terminal success when native linked plan archival acknowledges no record']
    : partialRetry ? ['--test-name-pattern=explicit retry completes linked plan archival']
    : bodyRead ? ['--test-name-pattern=plan and report body reads']
    : concurrentQueue ? ['--test-name-pattern=concurrent queue admissions']
      : lifecycle ? ['--test-name-pattern=W5 native AO (queue missing|archive retains|failed finalize)'] : []), test];
const started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), counts = {};
writeFileSync(join(root, 'test.log'), log);
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const receipt = { run_id: missingPlan ? 'W5-AO-PLAN-MISSING-ACK-20261024' : partialRetry ? 'W5-AO-PLAN-PARTIAL-RETRY-20261024' : bodyRead ? 'W5-AO-PLAN-BODY-READ-20261024' : concurrentQueue ? 'W5-AO-PLAN-CONCURRENT-QUEUE-20261024' : lifecycle ? 'W5-AO-PLAN-LIFECYCLE-20261024' : repair ? 'W5-AO-PLAN-SERVICE-REPAIR-20261024' : 'W5-AO-PLAN-SERVICE-20261024-b', started_at: started, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, counts,
  drift: files.filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(candidate, file)))),
  artifact: join(root, 'test.log'), candidate: join(root, 'candidate.json'), source_files: files.length,
  node: process.version, platform: process.platform, arch: process.arch,
  classification: 'AUTHOR_EXECUTED_BOUNDED_ASSERTIONS', whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(log); console.log(JSON.stringify(receipt));
assert.equal(result.status, repair || lifecycle || bodyRead ? 0 : 1); assert.deepEqual(receipt.drift, []);
assert.deepEqual(counts, { tests: missingPlan || partialRetry ? 2 : bodyRead || concurrentQueue ? 1 : lifecycle ? 3 : repair ? 6 : 4,
  pass: missingPlan ? 0 : partialRetry || bodyRead ? 1 : concurrentQueue ? 0 : lifecycle ? 3 : repair ? 6 : 2,
  fail: missingPlan ? 2 : partialRetry ? 1 : bodyRead ? 0 : concurrentQueue ? 1 : repair || lifecycle ? 0 : 2, cancelled: 0, skipped: 0 });
