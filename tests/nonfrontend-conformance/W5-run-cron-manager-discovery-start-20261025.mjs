import assert from 'node:assert/strict';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statfsSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-manager-discovery-start-20261025';
assert.equal(existsSync(root), false);
const disk = statfsSync(source), available = disk.bavail * disk.bsize;
assert.ok(available >= 10 * 1024 ** 3);
const test = 'tests/nonfrontend-conformance/W5-cron-manager-discovery-start-20261025.spec.ts';
const config = ts.readConfigFile(join(source, 'tsconfig.json'), ts.sys.readFile); assert.equal(config.error, undefined);
const optionsAt = directory => ({ ...ts.parseJsonConfigFileContent(config.config, ts.sys, directory).options, noEmit: true });
const program = ts.createProgram([join(source, test)], { ...optionsAt(source), allowJs: true, checkJs: false });
const files = [...new Set([...program.getSourceFiles().map(file => file.fileName)
  .filter(file => file.startsWith(source + '/') && !file.startsWith(join(source, 'node_modules') + '/'))
  .map(file => relative(source, file)), 'package.json', 'tsconfig.json'])].sort();
const queue = [...files];
for (let i = 0; i < queue.length; i++) {
  const file = queue[i];
  if (!/\.(ts|js|mts|mjs|cjs)$/.test(file)) continue;
  for (const item of ts.preProcessFile(readFileSync(join(source, file), 'utf8'), true, true).importedFiles) {
    if (!item.fileName.startsWith('.')) continue;
    const path = resolve(source, dirname(file), item.fileName), local = relative(source, path);
    if (!path.startsWith(source + '/') || !existsSync(path) || files.includes(local)) continue;
    files.push(local); queue.push(local);
  }
}
files.sort();
const candidate = join(root, 'candidate'); mkdirSync(candidate, { recursive: true });
for (const file of files) { mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(source, file), join(candidate, file)); }
symlinkSync(join(source, 'node_modules'), join(candidate, 'node_modules'));
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ source, candidate, files, tests: [test],
  dependency_boundary: 'Shared node_modules borrowed read-only by usage, not frozen', whole_clause_pass: false }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
  W5_ARTIFACT_ROOT: join(root, 'storage'), TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W5_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', test];
const started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), counts = {};
writeFileSync(join(root, 'test.log'), log);
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const checked = ts.createProgram([join(candidate, test)], optionsAt(candidate)), diagnostics = ts.getPreEmitDiagnostics(checked);
writeFileSync(join(root, 'types.log'), ts.formatDiagnosticsWithColorAndContext(diagnostics,
  { getCanonicalFileName: x => x, getCurrentDirectory: () => candidate, getNewLine: () => '\n' }));
const receipt = { run_id: 'W5-CRON-MANAGER-DISCOVERY-START-20261025', started_at: started, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, counts,
  candidate: join(root, 'candidate.json'), artifact: join(root, 'test.log'), source_files: files.length,
  drift: files.filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(candidate, file)))),
  focused_types: { roots: [test], diagnostics: diagnostics.length, sources: checked.getSourceFiles().length, noEmit: true },
  free_bytes_before: available, whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(log); console.log(JSON.stringify(receipt));
assert.equal(result.status, 0); assert.equal(result.signal, null); assert.deepEqual(receipt.drift, []);
assert.deepEqual(counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 }); assert.equal(diagnostics.length, 0);
