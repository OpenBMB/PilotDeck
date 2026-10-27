import assert from 'node:assert/strict';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statfsSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join, relative } from 'node:path';
import ts from 'typescript';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-capacity-repair-20261024';
const before = process.argv[2] === 'before-control';
assert.ok(process.argv[2] === undefined || before);
const runRoot = join(root, before ? 'before-control' : 'final');
const candidate = join(runRoot, 'candidate');
assert.equal(existsSync(candidate), false);
const disk = statfsSync(source);
assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const tests = ['tests/nonfrontend-conformance/W5-cron-claim-capacity-20261024.spec.ts',
  'tests/nonfrontend-conformance/W5-cron-pending-claim-drain-20261024.spec.ts',
  'tests/nonfrontend-conformance/W5-cron-capacity-repair-20261025.spec.ts'];
const config = ts.readConfigFile(join(source, 'tsconfig.json'), ts.sys.readFile);
assert.equal(config.error, undefined);
const optionsAt = directory => ({ ...ts.parseJsonConfigFileContent(config.config, ts.sys, directory).options,
  noEmit: true, baseUrl: directory, paths: { '@openbmb/pilotdeck-sdk': ['packages/sdk/src/index.ts'] } });
const live = ts.createProgram(tests.map(file => join(source, file)), optionsAt(source));
const prior = JSON.parse(readFileSync('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-live-owner-20261024/candidate-v3.json'));
const files = [...new Set([...prior.files, ...live.getSourceFiles().map(file => file.fileName)
  .filter(file => file.startsWith(source + '/') && !file.startsWith(join(source, 'node_modules') + '/'))
  .map(file => relative(source, file)), ...tests, 'tsconfig.json', 'package.json', 'packages/sdk/package.json'])].sort();
for (const file of files) {
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  copyFileSync(join(source, file), join(candidate, file));
}
symlinkSync(join(source, 'node_modules'), join(candidate, 'node_modules'));
const owners = ['src/cron/runtime/CronFire.ts', 'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronManager.ts'];
if (before) for (const file of owners) copyFileSync(join(root, 'before', file), join(candidate, file));
writeFileSync(join(runRoot, 'candidate.json'), JSON.stringify({ source, candidate, files, tests,
  dependency_boundary: 'node_modules borrowed read-only; not frozen', whole_clause_pass: false }, null, 2) + '\n');
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
  W5_ARTIFACT_ROOT: join(runRoot, 'storage'), TMPDIR: join(runRoot, 'tmp'),
  PILOT_HOME: join(runRoot, 'home'), PILOT_OUTPUT_DIR: join(runRoot, 'out') };
delete env.NODE_OPTIONS;
env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W5_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000',
  ...(before ? [tests[2]] : tests)];
const started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? '');
writeFileSync(join(runRoot, 'test.log'), log);
const counts = {};
for (const line of log.split('\n')) {
  const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line);
  if (match) counts[match[1]] = Number(match[2]);
}
const program = ts.createProgram(tests.map(file => join(candidate, file)), optionsAt(candidate));
const diagnostics = ts.getPreEmitDiagnostics(program);
writeFileSync(join(runRoot, 'types.log'), ts.formatDiagnosticsWithColorAndContext(diagnostics,
  { getCanonicalFileName: x => x, getCurrentDirectory: () => candidate, getNewLine: () => '\n' }));
const receipt = { run_id: 'W5-CRON-CAPACITY-REPAIR-20261025' + (before ? '-before-control' : '-final'), started_at: started, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, counts,
  drift: files.filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(candidate, file)))),
  candidate: join(runRoot, 'candidate.json'), artifact: join(runRoot, 'test.log'), source_files: files.length,
  focused_types: { diagnostics: diagnostics.length, sources: program.getSourceFiles().length, noEmit: true },
  node: process.version, platform: process.platform, arch: process.arch,
  classification: before ? 'AUTHOR_BEFORE_REPAIR_SUCCESSOR_COUNTEREXAMPLE' : 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW',
  windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false };
writeFileSync(join(runRoot, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log(log); console.log(JSON.stringify(receipt));
assert.equal(result.status, before ? 1 : 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: before ? 1 : 4, pass: before ? 0 : 4, fail: before ? 1 : 0, cancelled: 0, skipped: 0 });
assert.equal(diagnostics.length, 0); assert.deepEqual(receipt.drift, before ? owners.sort() : []);
