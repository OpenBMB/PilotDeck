import assert from 'node:assert/strict';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statfsSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join, relative } from 'node:path';
import ts from 'typescript';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/command-owner-repair-20261025';
const before = process.argv[2] === 'before-control';
assert.ok(process.argv[2] === undefined || before);
const runRoot = join(root, before ? 'before-control' : 'final-b'), candidate = join(runRoot, 'candidate');
assert.equal(existsSync(runRoot), false);
const disk = statfsSync(source); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const tests = ['tests/nonfrontend-conformance/W5-cron-create-input-20261024.spec.ts',
  'tests/nonfrontend-conformance/W5-cron-manager-update-input-20261024.spec.ts',
  'tests/nonfrontend-conformance/W5-cron-stop-input-20261024.spec.ts',
  'tests/nonfrontend-conformance/W5-ao-apply-input-20261024.spec.ts',
  'tests/nonfrontend-conformance/W5-cron-create-telemetry-repair-20261025.spec.ts'];
const config = ts.readConfigFile(join(source, 'tsconfig.json'), ts.sys.readFile);
assert.equal(config.error, undefined);
const optionsAt = directory => ({ ...ts.parseJsonConfigFileContent(config.config, ts.sys, directory).options,
  noEmit: true, baseUrl: directory, paths: { '@openbmb/pilotdeck-sdk': ['packages/sdk/src/index.ts'] } });
const live = ts.createProgram(tests.map(file => join(source, file)), optionsAt(source));
const priors = ['cron-live-owner-20261024/candidate-v3.json', 'r3520-fallback-713-a/candidate.json']
  .flatMap(file => JSON.parse(readFileSync(join('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5', file))).files);
const files = [...new Set([...priors, ...live.getSourceFiles().map(file => file.fileName)
  .filter(file => file.startsWith(source + '/') && !file.startsWith(join(source, 'node_modules') + '/'))
  .map(file => relative(source, file)), ...tests, 'tsconfig.json', 'package.json', 'packages/sdk/package.json'])].sort();
for (const file of files) {
  mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(source, file), join(candidate, file));
}
symlinkSync(join(source, 'node_modules'), join(candidate, 'node_modules'));
const owners = ['src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronManager.ts',
  'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/createApplyHandler.ts'];
if (before) for (const file of owners) copyFileSync(join(root, 'before', file), join(candidate, file));
writeFileSync(join(runRoot, 'candidate.json'), JSON.stringify({ source, candidate, files, tests,
  substitutions: before ? owners : [], dependency_boundary: 'node_modules borrowed read-only; not frozen', whole_clause_pass: false }, null, 2) + '\n');
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
  W5_ARTIFACT_ROOT: join(runRoot, 'storage'), TMPDIR: join(runRoot, 'tmp'),
  PILOT_HOME: join(runRoot, 'home'), PILOT_OUTPUT_DIR: join(runRoot, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W5_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', ...(before ? [tests.at(-1)] : tests)];
const started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), counts = {};
writeFileSync(join(runRoot, 'test.log'), log);
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const program = ts.createProgram(tests.map(file => join(candidate, file)), optionsAt(candidate));
const diagnostics = ts.getPreEmitDiagnostics(program);
writeFileSync(join(runRoot, 'types.log'), ts.formatDiagnosticsWithColorAndContext(diagnostics,
  { getCanonicalFileName: x => x, getCurrentDirectory: () => candidate, getNewLine: () => '\n' }));
const receipt = { run_id: 'W5-COMMAND-OWNER-REPAIR-20261025-' + (before ? 'before-control' : 'final-b'),
  started_at: started, finished_at: new Date().toISOString(), command: [process.execPath, ...args], cwd: candidate,
  exit_code: result.status, signal: result.signal, counts, candidate: join(runRoot, 'candidate.json'), artifact: join(runRoot, 'test.log'),
  drift: files.filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(candidate, file)))), source_files: files.length,
  focused_types: { diagnostics: diagnostics.length, sources: program.getSourceFiles().length, noEmit: true },
  node: process.version, platform: process.platform, arch: process.arch,
  classification: before ? 'AUTHOR_BEFORE_REPAIR_SUCCESSOR_COUNTEREXAMPLE' : 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW',
  windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false };
writeFileSync(join(runRoot, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log(log); console.log(JSON.stringify(receipt));
assert.equal(result.status, before ? 1 : 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: before ? 1 : 12, pass: before ? 0 : 12, fail: before ? 1 : 0, cancelled: 0, skipped: 0 });
assert.equal(diagnostics.length, 0); assert.deepEqual(receipt.drift, before ? owners.sort() : []);
