import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statfsSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const author = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const testFile = 'tests/nonfrontend-conformance/W6-remediation-automation-reentry.spec.ts';
const bundleFile = 'src/cli/ProjectAutomationBundle.ts';
const latest = process.argv[2] === '693-695';
assert.ok(process.argv[2] === undefined || latest);
const sources = (latest ? ['automation-waiters-693', 'automation-multiple-695']
  : ['automation-restart-689', 'automation-retry-691']).map(name => join(author, name));
const read = file => readFileSync(file, 'utf8');
function diskGate() {
  const disk = statfsSync(author), available = disk.bavail * disk.bsize;
  assert.ok(available >= 10 * 1024 ** 3, 'Artifact task requires at least10GiB available');
  return available;
}
const original = read(join(author, 'repair686', testFile));
const ten = read(join(author, 'automation-restart-689', testFile)), twelve = read(join(author, 'automation-retry-691', testFile));
assert.equal(ten, read(join(author, 'automation-restart-red688', testFile)));
assert.ok(ten.slice(ten.indexOf('function deferred()')).startsWith(original.slice(original.indexOf('function deferred()'))));
assert.ok(twelve.slice(twelve.indexOf('function deferred()')).startsWith(ten.slice(ten.indexOf('function deferred()'))));
assert.ok(readFileSync(join(sources[0], bundleFile)).equals(readFileSync(join(sources[1], bundleFile))));
if (latest) {
  assert.equal(read(join(sources[0], testFile)), read(join(author, 'automation-waiters-red692', testFile)));
  assert.ok(read(join(sources[0], testFile)).startsWith(twelve));
  assert.ok(read(join(sources[1], testFile)).startsWith(read(join(sources[0], testFile))));
}
for (const source of sources) {
  const manifest = JSON.parse(read(join(source, 'overlay-manifest.json')));
  assert.equal(manifest.baseline, join(author, 'repair686'));
  for (const file of [bundleFile, testFile]) assert.ok(manifest.overrides.includes(file));
  for (const file of ['src/cron/runtime/CronManager.ts', 'src/cron/runtime/CronRuntime.ts',
    'src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts']) {
    assert.ok(readFileSync(join(source, file)).equals(readFileSync(join(author, 'repair686', file))), file);
  }
}

for (const [index, source] of sources.entries()) {
  const availableBefore = diskGate(), group = latest ? (index === 0 ? '693' : '695') : (index === 0 ? '689' : '691');
  const reviewId = latest ? '3290' : '3210';
  const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r' + reviewId + '-lifecycle' + group + '-a';
  assert.ok(!existsSync(root)); mkdirSync(root);
  const files = new Set();
  function visit(file) {
    if (files.has(file)) return;
    files.add(file);
    mkdirSync(dirname(join(root, file)), { recursive: true });
    copyFileSync(join(source, file), join(root, file));
    if (!/\.[cm]?[jt]sx?$/.test(file)) return;
    // Follow emitted runtime imports, excluding the large type-only dependency graph.
    const emitted = /\.[cm]?tsx?$/.test(file)
      ? ts.transpileModule(read(join(source, file)), { fileName: file,
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
      : read(join(source, file));
    for (const item of ts.preProcessFile(emitted, true, true).importedFiles) {
      if (!item.fileName.startsWith('.')) continue;
      const requested = resolve(dirname(join(source, file)), item.fileName);
      const selected = [requested.replace(/\.js$/, '.ts'), requested.replace(/\.js$/, '.tsx'), requested,
        requested + '.ts', requested + '.tsx', requested + '.js', join(requested, 'index.ts')]
        .find(path => existsSync(path) && statSync(path).isFile());
      assert.ok(selected && selected.startsWith(source + '/'), file + ': ' + item.fileName);
      visit(relative(source, selected));
    }
  }
  visit(testFile); visit('package.json');
  symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
  const preserved = [];
  for (const name of ['automation-reentry-red686.log', 'automation-restart-red688.log', ...(latest ? ['automation-waiters-red692.log'] : [])]) {
    const original = join(author, name), copy = join(root, name), mtime = statSync(original).mtimeMs;
    copyFileSync(original, copy); preserved.push({ original, copy, mtime_ms: mtime });
  }
  copyFileSync(join(source, 'overlay-manifest.json'), join(root, 'author-overlay-manifest.json'));
  const candidate = join(root, 'candidate.json');
  const comparisons = [...files].map(file => ({ file,
    current_equal: existsSync(join(cwd, file)) && readFileSync(join(cwd, file)).equals(readFileSync(join(source, file))) }));
  writeFileSync(candidate, JSON.stringify({ source, files: [...files], tests: [testFile], comparisons,
    available_bytes_before: availableBefore, source_bytes: [...files].reduce((sum, file) => sum + statSync(join(root, file)).size, 0),
    profile: 'Exact overlay minimal emitted-runtime import closure; read-only borrowed dependencies; no dist build' }, null, 2) + '\n');
  const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
    W5_ARTIFACT_ROOT: root, W6_ARTIFACT_ROOT: root, W6_REMEDIATION_SNAPSHOT: root,
    TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
  delete env.NODE_OPTIONS;
  env.TMP = env.TEMP = env.TMPDIR;
  for (const key of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
  const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000'];
  if (latest) args.push(index === 0
    ? '--test-name-pattern=^(old stop waiters|synchronous provider|native (cron|alwaysOn) restart|native partial startup rollback)'
    : '--test-name-pattern=^multiple startup rollback failures ');
  else if (index === 1) args.push('--test-name-pattern=^native partial startup rollback permits ');
  args.push(testFile);
  const beforeRun = diskGate(), started = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 45000, maxBuffer: 2 * 1024 * 1024 });
  const finished = new Date().toISOString(), artifact = join(root, 'test.log');
  writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
  const lines = (result.stdout ?? '').split('\n'), counts = {};
  for (const line of lines) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
  const drift = [...files].filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(root, file))));
  for (const item of preserved) {
    assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
    assert.equal(statSync(item.original).mtimeMs, item.mtime_ms);
  }
  const receipt = { run_id: 'W5-' + reviewId + '-lifecycle' + group + '-a', author: 'W5', source, cwd: root,
    started_at: started, finished_at: finished, command: [process.execPath, ...args],
    exit_code: result.status, signal: result.signal, error: result.error?.message, artifact, candidate,
    counts, passing: lines.filter(line => /^ok /.test(line)), failing: lines.filter(line => /^not ok /.test(line)),
    drift, preserved, available_bytes_before_run: beforeRun, tsx_cache_disabled: true,
    platform: process.platform, arch: process.arch, node: process.version,
    independent_disposition: 'PENDING_W5_REVIEW', current_whole_dependency_closure_accepted: false,
    windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false };
  writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
  console.log(JSON.stringify(receipt));
  assert.equal(result.status, 0); assert.deepEqual(drift, []);
  assert.equal(counts.pass, latest ? (index === 0 ? 7 : 1) : (index === 0 ? 10 : 2));
  assert.equal(counts.fail, 0); assert.equal(counts.cancelled, 0);
}
