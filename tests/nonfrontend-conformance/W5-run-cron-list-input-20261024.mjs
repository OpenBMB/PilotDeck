import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const limit = process.argv[2] === 'limit';
const observer = process.argv[2] === 'observer';
assert.ok(process.argv[2] === undefined || limit || observer);
const suffix = limit ? '-c' : '-b';
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/'
  + (observer ? 'cron-direct-observer-20261024' : 'cron-list-input-20261024' + suffix);
assert.equal(existsSync(root), false);
const disk = statfsSync(source); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const prior = JSON.parse(readFileSync('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-live-owner-20261024/candidate-v3.json'));
const test = observer ? 'tests/nonfrontend-conformance/W5-cron-direct-observer-20261024.spec.ts'
  : 'tests/nonfrontend-conformance/W5-cron-list-input-20261024.spec.ts';
const files = [...new Set([...prior.files, test])].sort(), candidate = join(root, 'candidate');
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  copyFileSync(join(source, file), join(candidate, file));
}
symlinkSync(join(source, 'node_modules'), join(candidate, 'node_modules'));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
  W5_ARTIFACT_ROOT: join(root, 'storage'), TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W5_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ source, candidate, files, tests: [test],
  dependencies: 'node_modules borrowed read-only; bytes not independently frozen', whole_clause_pass: false }, null, 2));
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000',
  ...(observer ? [] : ['--test-name-pattern=' + (limit ? 'history limit during' : 'history selection and limit')]), test];
const started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), counts = {};
writeFileSync(join(root, 'test.log'), log);
for (const line of log.split('\n')) { const m = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (m) counts[m[1]] = Number(m[2]); }
const receipt = { run_id: observer ? 'W5-CRON-DIRECT-OBSERVER-20261024' : 'W5-CRON-LIST-INPUT-20261024' + suffix,
  started_at: started, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, counts,
  artifact: join(root, 'test.log'), candidate: join(root, 'candidate.json'), source_files: files.length,
  drift: files.filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(candidate, file)))),
  classification: 'AUTHOR_EXECUTED_BOUNDED_INPUT_ASSERTIONS', whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(log); console.log(JSON.stringify(receipt));
assert.equal(result.status, observer ? 0 : 1); assert.equal(result.signal, null); assert.deepEqual(receipt.drift, []);
assert.deepEqual(counts, { tests: observer ? 1 : 3, pass: 1, fail: observer ? 0 : 2, cancelled: 0, skipped: 0 });
