import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const [name, test, suffix = 'a', ...dataInputs] = process.argv.slice(2);
assert.ok(/^[a-z0-9-]+$/.test(name)); assert.ok(/^tests\/nonfrontend-conformance\/W5-[\w-]+\.spec\.ts$/.test(test));
function gate() { const s = statfsSync(cwd), available = s.bavail * s.bsize; assert.ok(available >= 10 * 1024 ** 3); return available; }
const available = gate(), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-' + name + '-' + suffix;
assert.ok(!existsSync(root)); mkdirSync(root);
const files = new Set();
function visit(file) {
  if (files.has(file)) return; files.add(file); mkdirSync(dirname(join(root, file)), { recursive: true });
  copyFileSync(join(cwd, file), join(root, file));
  if (!/\.[cm]?[jt]sx?$/.test(file)) return;
  const raw = readFileSync(join(cwd, file), 'utf8');
  const emitted = /\.[cm]?tsx?$/.test(file) ? ts.transpileModule(raw, { fileName: file,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText : raw;
  for (const item of ts.preProcessFile(emitted, true, true).importedFiles) {
    if (!item.fileName.startsWith('.')) continue;
    const requested = resolve(dirname(join(cwd, file)), item.fileName);
    const selected = [requested.replace(/\.js$/, '.ts'), requested.replace(/\.js$/, '.tsx'), requested,
      requested + '.ts', requested + '.tsx', join(requested, 'index.ts')].find(p => existsSync(p) && statSync(p).isFile());
    assert.ok(selected?.startsWith(cwd + '/'), file + ':' + item.fileName); visit(relative(cwd, selected));
  }
}
visit(test); visit('package.json');
for (const input of dataInputs) {
  assert.ok(/^src\/[\w/-]+\.ts$/.test(input) || /^products\/[\w./-]+\.(json|yaml|yml|md)$/.test(input));
  assert.ok(!input.split('/').includes('..')); visit(input);
}
symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
const candidate = join(root, 'candidate.json');
writeFileSync(candidate, JSON.stringify({ source: cwd, files: [...files], tests: [test], available_bytes_before: available,
  source_bytes: [...files].reduce((sum, file) => sum + statSync(join(root, file)).size, 0),
  profile: 'Minimal emitted-runtime closure; no dist/build; borrowed dependencies read-only' }, null, 2) + '\n');
const env = { ...process.env, W5_ARTIFACT_ROOT: root, W6_ARTIFACT_ROOT: root, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
  TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const beforeRun = gate(), args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', test];
if (process.env.W5_TEST_NAME_PATTERN) args.splice(args.length - 1, 0, '--test-name-pattern=' + process.env.W5_TEST_NAME_PATTERN);
const started = new Date().toISOString(), result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 45000, maxBuffer: 2 * 1024 * 1024 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n'), counts = {};
for (const line of lines) { const m = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (m) counts[m[1]] = Number(m[2]); }
const receipt = { run_id: 'W5-3300-' + name + '-' + suffix, author: 'W5', cwd: root, source: cwd, candidate, artifact,
  started_at: started, finished_at: new Date().toISOString(), command: [process.execPath, ...args], exit_code: result.status,
  signal: result.signal, error: result.error?.message, counts, passing: lines.filter(l => /^ok /.test(l)), failing: lines.filter(l => /^not ok /.test(l)),
  drift: [...files].filter(f => !readFileSync(join(cwd, f)).equals(readFileSync(join(root, f)))), available_bytes_before_run: beforeRun,
  node: process.version, platform: process.platform, arch: process.arch, tsx_cache_disabled: true,
  windows: 'USER_EXCLUDED_NOT_TESTED', current_whole_dependency_closure_accepted: false, whole_clause_pass: false };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log(JSON.stringify(receipt)); process.exitCode = result.status === 0 && receipt.drift.length === 0 ? 0 : 1;
