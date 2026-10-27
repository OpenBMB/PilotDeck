import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join } from 'node:path';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const source = join(base, 'telemetry-queue-830'), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r4560-telemetry-830-a';
const read = p => readFileSync(p, 'utf8'), json = p => JSON.parse(read(p));
function gate() { const s = statfsSync(cwd), n = s.bavail * s.bsize; assert.ok(n >= 10 * 1024 ** 3); return n; }
const available = gate(); assert.ok(!existsSync(root));
const author = json(source + '.json'), manifest = json(author.candidateFiles), red = join(base, 'telemetry-queue-red828');
assert.equal(author.exit, 0); assert.equal(author.signal, null); assert.equal(manifest.candidate, source);
const fixture = 'tests/nonfrontend-conformance/W6-remediation-telemetry-batch-retry.spec.ts';
assert.ok(readFileSync(join(source, fixture)).equals(readFileSync(join(red, fixture))));
assert.ok(read(red + '.log').includes('# fail 2'));
const sender = 'src/telemetry/sender.ts';
assert.equal(read(join(source, sender)), read(join(red, sender)).replace('for (const item of batch) {', 'for (const item of batch.reverse()) {'));
const tests = author.command.filter(s => s.startsWith('tests/'));
for (const file of tests) assert.ok(manifest.files.includes(file));
mkdirSync(root);
for (const file of manifest.files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(root, file)), { recursive: true }); copyFileSync(join(source, file), join(root, file));
}
symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
const preserved = [];
for (const file of [source + '.json', source + '.log', author.candidateFiles, red + '.json', red + '.log', join(red, 'candidate.json'), join(red, fixture), join(red, sender)]) {
  const copy = join(root, 'preserved-' + preserved.length); copyFileSync(file, copy); preserved.push({ original: file, copy, mtime_ms: statSync(file).mtimeMs });
}
const candidate = join(root, 'candidate.json'); writeFileSync(candidate, JSON.stringify({ source, files: manifest.files, tests, available_bytes_before: available,
  scope: 'Exact W6 frozen830 runtime/test inputs;unchanged original828 fixture and one-line repair verified;W5-owned isolated replay' }, null, 2) + '\n');
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', W6_ARTIFACT_ROOT: join(root, 'owned'), W5_ARTIFACT_ROOT: join(root, 'owned'),
  TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const args = author.command.slice(1), before = gate(), started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 45000, maxBuffer: 2 * 1024 * 1024 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n'), counts = {};
for (const line of lines) { const m = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (m) counts[m[1]] = Number(m[2]); }
for (const p of preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const receipt = { run_id: 'W5-4560-telemetry-830-a', author: 'W5 nonauthor reviewer', source, cwd: root, candidate, artifact,
  command: [process.execPath, ...args], started_at: started, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal, counts,
  passing: lines.filter(l => /^ok /.test(l)), failing: lines.filter(l => /^not ok /.test(l)), preserved,
  drift: manifest.files.filter(f => !readFileSync(join(source, f)).equals(readFileSync(join(root, f)))),
  current_drift: manifest.files.filter(f => !existsSync(join(cwd, f)) || !readFileSync(join(cwd, f)).equals(readFileSync(join(root, f)))),
  exact_original_fixture: true, exact_one_line_repair: true, available_bytes_before_run: before,
  scope: 'Two original held503 batch retry/exhaustion controls,three overflow/toggle,two original shutdown and one native loopback idempotent receiver. All model/provider/channel effects absent;fetch fixtures or private127.0.0.1 only.',
  independent_disposition: 'PENDING_EXACT_FROZEN_REVIEW', whole_clause_pass: false, current_whole_dependency_closure_accepted: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
assert.equal(result.status, 0); assert.deepEqual(counts, { tests: 8, pass: 8, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(receipt.drift, []);
