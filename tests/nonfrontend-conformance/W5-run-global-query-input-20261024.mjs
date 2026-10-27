import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import ts from 'typescript';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const refusals = process.argv[2] === 'refusals';
const aoObserver = process.argv[2] === 'ao-observer';
const partialQuery = process.argv[2] === 'partial-query';
const stopFailure = process.argv[2] === 'stop-failure-current';
const migrationInput = process.argv[2] === 'ao-migration-input';
const publicPartialEvent = process.argv[2] === 'ao-public-partial-event';
const publicPartialEventB = process.argv[2] === 'ao-public-partial-event-b';
const publicPartialEventC = process.argv[2] === 'ao-public-partial-event-c';
const publicPartialEventD = process.argv[2] === 'ao-public-partial-event-d';
const partialEventMode = publicPartialEvent || publicPartialEventB || publicPartialEventC || publicPartialEventD;
assert.ok(process.argv[2] === undefined || refusals || aoObserver || partialQuery || stopFailure || migrationInput || partialEventMode);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/'
  + (publicPartialEventD ? 'ao-public-partial-event-20261025-d' : publicPartialEventC ? 'ao-public-partial-event-20261025-c' : publicPartialEventB ? 'ao-public-partial-event-20261025-b' : publicPartialEvent ? 'ao-public-partial-event-20261025' : migrationInput ? 'ao-migration-input-20261025' : stopFailure ? 'cron-stop-failure-current-20261025' : partialQuery ? 'cron-global-partial-query-20261025' : aoObserver ? 'ao-direct-observer-20261024-b' : refusals ? 'cron-query-refusal-20261024' : 'cron-global-query-input-20261024-b');
assert.equal(existsSync(root), false);
const disk = statfsSync(source); assert.ok(disk.bavail * disk.bsize > 10 * 1024 ** 3);
const test = 'tests/nonfrontend-conformance/' + (partialEventMode ? 'W5-ao-public-partial-event-20261025.spec.ts' : migrationInput ? 'W5-ao-migration-input-20261025.spec.ts' : stopFailure ? 'W5-cron-stop-failure-1140.spec.ts' : partialQuery ? 'W5-cron-global-partial-query-20261025.spec.ts' : aoObserver ? 'W5-ao-direct-observer-20261024.spec.ts' : refusals ? 'W5-cron-query-refusal-20261024.spec.ts' : 'W5-cron-global-query-input-20261024.spec.ts');
const config = ts.readConfigFile(join(source, 'tsconfig.json'), ts.sys.readFile); assert.equal(config.error, undefined);
const optionsAt = directory => ({ ...ts.parseJsonConfigFileContent(config.config, ts.sys, directory).options,
  noEmit: true, baseUrl: directory, paths: { '@openbmb/pilotdeck-sdk': ['packages/sdk/src/index.ts'] } });
const program = ts.createProgram([join(source, test)], optionsAt(source));
const prior = JSON.parse(readFileSync('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/stable-owner-repair-20261024/cron/candidate.json'));
const files = [...new Set([...(migrationInput || publicPartialEvent ? [] : prior.files), ...program.getSourceFiles().map(file => file.fileName)
  .filter(file => file.startsWith(source + '/') && !file.startsWith(join(source, 'node_modules') + '/'))
  .map(file => relative(source, file)), test, 'package.json', 'tsconfig.json', 'packages/sdk/package.json'])].sort();
const candidate = join(root, 'candidate'); mkdirSync(candidate, { recursive: true });
for (const file of files) { mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(source, file), join(candidate, file)); }
symlinkSync(join(source, 'node_modules'), join(candidate, 'node_modules'));
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ source, candidate, files, tests: [test],
  dependency_boundary: 'node_modules borrowed read-only; dependency bytes not frozen', whole_clause_pass: false }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
  W5_ARTIFACT_ROOT: join(root, 'storage'), TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W5_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000',
  ...(stopFailure ? ['--test-name-pattern=W5 1140 Cron (failed fire drain still clears|shutdown preserves simultaneous)'] : []), test];
const started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), counts = {};
writeFileSync(join(root, 'test.log'), log);
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const checked = ts.createProgram([join(candidate, test)], optionsAt(candidate)), diagnostics = ts.getPreEmitDiagnostics(checked);
writeFileSync(join(root, 'types.log'), ts.formatDiagnosticsWithColorAndContext(diagnostics,
  { getCanonicalFileName: x => x, getCurrentDirectory: () => candidate, getNewLine: () => '\n' }));
const receipt = { run_id: publicPartialEventD ? 'W5-AO-PUBLIC-PARTIAL-EVENT-20261025-D' : publicPartialEventC ? 'W5-AO-PUBLIC-PARTIAL-EVENT-20261025-C' : publicPartialEventB ? 'W5-AO-PUBLIC-PARTIAL-EVENT-20261025-B' : publicPartialEvent ? 'W5-AO-PUBLIC-PARTIAL-EVENT-20261025' : migrationInput ? 'W5-AO-MIGRATION-INPUT-20261025' : stopFailure ? 'W5-CRON-STOP-FAILURE-CURRENT-20261025' : partialQuery ? 'W5-CRON-GLOBAL-PARTIAL-QUERY-20261025' : aoObserver ? 'W5-AO-DIRECT-OBSERVER-20261024' : refusals ? 'W5-CRON-QUERY-REFUSAL-20261024' : 'W5-CRON-GLOBAL-QUERY-INPUT-20261024', started_at: started, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, counts,
  candidate: join(root, 'candidate.json'), artifact: join(root, 'test.log'), source_files: files.length,
  drift: files.filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(candidate, file)))),
  focused_types: { roots: [test], diagnostics: diagnostics.length, sources: checked.getSourceFiles().length, noEmit: true },
  whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(log); console.log(JSON.stringify(receipt));
assert.equal(result.status, stopFailure ? 1 : 0); assert.equal(result.signal, null); assert.deepEqual(receipt.drift, []);
assert.deepEqual(counts, { tests: partialEventMode ? 1 : refusals ? 4 : 2, pass: stopFailure ? 0 : partialEventMode ? 1 : refusals ? 4 : 2,
  fail: stopFailure ? 2 : 0, cancelled: 0, skipped: 0 }); assert.equal(diagnostics.length, 0);
