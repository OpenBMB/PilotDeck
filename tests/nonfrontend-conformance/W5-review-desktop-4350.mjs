import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022', base = join(artifacts, 'W6/remediation');
const source = join(base, 'desktop-file-807'), root = join(artifacts, 'W5/r4350-desktop-file-807-a');
const read = p => readFileSync(p, 'utf8'), json = p => JSON.parse(read(p));
function gate() { const d = statfsSync(cwd), n = d.bavail * d.bsize; assert.ok(n >= 10 * 1024 ** 3); return n; }
const available = gate(); assert.ok(!existsSync(root));
const author = json(source + '.json'), manifest = json(author.candidateFiles);
assert.equal(author.exit, 0); assert.equal(author.cwd, source); assert.equal(manifest.candidate, source);
const original = join(artifacts, 'W5/r3300-desktop-debugger-refusal-4080-a');
const fixture = 'tests/nonfrontend-conformance/W5-desktop-debugger-refusal-4080.spec.ts';
assert.ok(readFileSync(join(original, fixture)).equals(readFileSync(join(source, fixture))));
assert.equal(json(join(original, 'receipt.json')).exit_code, 1);
const types = json(join(base, 'desktop-types808.json')); assert.equal(types.exit, 0); assert.equal(types.summary.diagnostics, 0);
mkdirSync(root);
for (const file of manifest.files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(root, file)), { recursive: true }); copyFileSync(join(source, file), join(root, file));
}
symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
const preserved = [];
for (const file of [source + '.json', source + '.log', author.candidateFiles, join(original, 'receipt.json'), join(original, 'test.log'),
  join(original, 'candidate.json'), join(original, fixture), ...['desktop-file-red786.json', 'desktop-file-red786.log', 'desktop-file-788.json',
  'desktop-file-788.log', 'desktop-types808.json', 'desktop-types808.log'].map(p => join(base, p))]) {
  const copy = join(root, 'preserved-' + preserved.length); copyFileSync(file, copy); preserved.push({ original: file, copy, mtime_ms: statSync(file).mtimeMs });
}
const candidate = join(root, 'candidate.json'); writeFileSync(candidate, JSON.stringify({ source, files: manifest.files, tests: manifest.files.filter(p => p.includes('test')),
  scope: 'Exact frozen807 sparse runtime;borrowed dependencies read-only;no shared build', available_bytes_before: available }, null, 2) + '\n');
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
const receipt = { run_id: 'W5-4350-desktop-file-807-a', author: 'W5 nonauthor reviewer', source, cwd: root, candidate, artifact, command: [process.execPath, ...args],
  started_at: started, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal, error: result.error?.message, counts,
  passing: lines.filter(l => /^ok /.test(l)), failing: lines.filter(l => /^not ok /.test(l)), preserved,
  drift: manifest.files.filter(f => !readFileSync(join(source, f)).equals(readFileSync(join(root, f)))),
  current_drift: manifest.files.filter(f => !existsSync(join(cwd, f)) || !readFileSync(join(cwd, f)).equals(readFileSync(join(root, f)))),
  available_bytes_before_run: before, independent_disposition: 'PENDING_EXACT_FROZEN_REVIEW', original_fixture_equal: true,
  windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
assert.equal(result.status, 0); assert.deepEqual(counts, { tests: 17, pass: 17, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(receipt.drift, []);
assert.ok(read(artifact).includes('"exact_reason":true,"commands":0,"detaches":0,"listeners":[]'));
