import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const [id] = process.argv.slice(2);
assert.ok(['acp-load-eof-740', 'http-body-isolation-745'].includes(id));
const authorBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const source = join(authorBase, id), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3820-' + id + '-a';
const read = file => readFileSync(file, 'utf8');
function gate() { const s = statfsSync(workspace), bytes = s.bavail * s.bsize; assert.ok(bytes >= 10 * 1024 ** 3); return bytes; }
const available = gate(); assert.ok(!existsSync(root));
const author = JSON.parse(read(source + '.json')), manifest = JSON.parse(read(author.candidateFiles));
assert.equal(author.exit, 0); assert.equal(author.cwd, source); assert.equal(manifest.candidate, source);
mkdirSync(root);
for (const file of manifest.files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(root, file)), { recursive: true }); copyFileSync(join(source, file), join(root, file));
}
const runtimeClosure = new Set();
function visit(file) {
  if (runtimeClosure.has(file)) return;
  assert.ok(manifest.files.includes(file), 'Missing frozen runtime import: ' + file); runtimeClosure.add(file);
  const raw = read(join(source, file));
  const emitted = ts.transpileModule(raw, { fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  for (const item of ts.preProcessFile(emitted, true, true).importedFiles) {
    if (!item.fileName.startsWith('.')) continue;
    const target = resolve(dirname(join(source, file)), item.fileName);
    const selected = [target.replace(/\.js$/, '.ts'), target.replace(/\.js$/, '.tsx'), target].find(f => existsSync(f));
    assert.ok(selected?.startsWith(source + '/')); visit(relative(source, selected));
  }
}
const tests = author.command.filter(a => /^tests\/.+\.spec\.ts$/.test(a)); assert.equal(tests.length, 1); visit(tests[0]);
symlinkSync(join(workspace, 'node_modules'), join(root, 'node_modules'));
const retained = id === 'acp-load-eof-740' ? ['acp-load-eof-739.json', 'acp-load-eof-739.log', 'acp-types741.json']
  : ['http-body-isolation-743.json', 'http-body-isolation-743.log', 'http-types744.json', 'http-types744.log', 'http-types746.json'];
const preserved = [];
for (const file of [source + '.json', source + '.log', author.candidateFiles, ...retained.map(f => join(authorBase, f))]) {
  const copy = join(root, 'preserved-' + preserved.length); copyFileSync(file, copy);
  preserved.push({ original: file, copy, mtime_ms: statSync(file).mtimeMs });
}
const candidate = join(root, 'candidate.json');
writeFileSync(candidate, JSON.stringify({ source, files: manifest.files, tests, runtime_closure: [...runtimeClosure], available_bytes_before: available }, null, 2) + '\n');
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', W6_ARTIFACT_ROOT: join(root, 'owned'),
  TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const args = author.command.slice(1), before = gate(), started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 45000, maxBuffer: 2 * 1024 * 1024 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n'), counts = {};
for (const line of lines) { const m = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (m) counts[m[1]] = Number(m[2]); }
for (const p of preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const receipt = { run_id: 'W5-3820-' + id + '-a', source, cwd: root, candidate, artifact, command: [process.execPath, ...args],
  started_at: started, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal, error: result.error?.message, counts,
  passing: lines.filter(l => /^ok /.test(l)), failing: lines.filter(l => /^not ok /.test(l)), preserved,
  drift: manifest.files.filter(f => !readFileSync(join(source, f)).equals(readFileSync(join(root, f)))),
  current_drift: manifest.files.filter(f => !existsSync(join(workspace, f)) || !readFileSync(join(workspace, f)).equals(readFileSync(join(root, f)))),
  available_bytes_before_run: before, node: process.version, platform: process.platform, arch: process.arch,
  independent_disposition: 'PENDING_W5_EXACT_FROZEN_REVIEW', windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
assert.equal(result.status, 0); assert.deepEqual(counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(receipt.drift, []);
