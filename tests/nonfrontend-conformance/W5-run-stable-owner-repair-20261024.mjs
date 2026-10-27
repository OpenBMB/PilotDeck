import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const root = join(artifacts, 'stable-owner-repair-20261024');
const mode = process.argv[2];
assert.ok(['ao', 'ao-b', 'cron', 'queue-before'].includes(mode));
const ao = mode !== 'cron';
const tests = ao ? ['tests/nonfrontend-conformance/W5-ao-plan-service-20261024.spec.ts',
  'tests/nonfrontend-conformance/W5-ao-plan-lifecycle-20261024.spec.ts']
  : ['tests/nonfrontend-conformance/W5-cron-list-input-20261024.spec.ts'];
const prior = JSON.parse(readFileSync(join(artifacts, ao ? 'r3520-fallback-713-a/candidate.json'
  : 'cron-live-owner-20261024/candidate-v3.json')));
const files = [...new Set([...prior.files, ...tests])].sort();
const runRoot = join(root, mode), candidate = join(runRoot, 'candidate');
assert.equal(existsSync(runRoot), false);
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  copyFileSync(join(source, file), join(candidate, file));
}
const owner = 'src/always-on/web/DiscoveryPlanService.ts';
if (mode === 'queue-before') copyFileSync(join(root, 'before', owner), join(candidate, owner));
symlinkSync(join(source, 'node_modules'), join(candidate, 'node_modules'));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
  W5_ARTIFACT_ROOT: join(runRoot, 'storage'), TMPDIR: join(runRoot, 'tmp'),
  PILOT_HOME: join(runRoot, 'home'), PILOT_OUTPUT_DIR: join(runRoot, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W5_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
writeFileSync(join(runRoot, 'candidate.json'), JSON.stringify({ source, candidate, files, tests,
  substitutions: mode === 'queue-before' ? { [owner]: join(root, 'before', owner) } : {},
  dependency_boundary: 'node_modules borrowed read-only; dependency bytes not frozen', whole_clause_pass: false }, null, 2));
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000',
  ...(mode === 'queue-before' ? ['--test-name-pattern=concurrent queue admissions']
    : ao ? ['--test-name-pattern=W5 (native AO (queue missing|archive retains|failed finalize|concurrent queue|plan and report|finalize explicit|archive explicit|plan service|queue event)|repaired AO)'] : []),
  ...(mode === 'queue-before' ? [tests[1]] : tests)];
const started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), counts = {};
writeFileSync(join(runRoot, 'test.log'), log);
for (const line of log.split('\n')) {
  const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line);
  if (match) counts[match[1]] = Number(match[2]);
}
const drift = files.filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(candidate, file))));
const receipt = { run_id: 'W5-STABLE-OWNER-REPAIR-20261024-' + mode, started_at: started,
  finished_at: new Date().toISOString(), command: [process.execPath, ...args], cwd: candidate,
  exit_code: result.status, signal: result.signal, counts, drift,
  artifact: join(runRoot, 'test.log'), candidate: join(runRoot, 'candidate.json'), source_files: files.length,
  classification: mode === 'queue-before' ? 'AUTHOR_COUNTEREXAMPLE_SUCCESSOR_FIXTURE_CONTROL' : 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW',
  whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(runRoot, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(log); console.log(JSON.stringify(receipt));
assert.equal(result.status, mode === 'queue-before' ? 1 : 0); assert.equal(result.signal, null);
assert.deepEqual(drift, mode === 'queue-before' ? [owner] : []);
const count = mode === 'queue-before' ? 1 : ao ? 13 : 6;
assert.deepEqual(counts, { tests: count, pass: mode === 'queue-before' ? 0 : count,
  fail: mode === 'queue-before' ? 1 : 0, cancelled: 0, skipped: 0 });
