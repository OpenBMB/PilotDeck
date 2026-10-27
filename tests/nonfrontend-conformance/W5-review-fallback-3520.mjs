import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const authors = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const name = process.argv[2] ?? 'automation-fallback-final-709';
assert.ok(['automation-fallback-final-709', 'automation-fallback-713'].includes(name));
const is713 = name.endsWith('713');
const source = join(authors, name), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
function gate() { const s = statfsSync(artifacts), bytes = s.bavail * s.bsize; assert.ok(bytes >= 10 * 1024 ** 3); return bytes; }
const available = gate(), root = join(artifacts, is713 ? 'r3520-fallback-713-a' : 'r3520-fallback-709-a'); assert.ok(!existsSync(root));
const read = f => readFileSync(f, 'utf8'), original = JSON.parse(read(join(authors, name + '.json'))), manifest = JSON.parse(read(original.candidateFiles));
assert.equal(original.exit, 0); assert.equal(manifest.candidate, source); assert.equal(new Set(manifest.files).size, manifest.files.length);
const test = 'tests/nonfrontend-conformance/W5-standalone-apply-drain-3320.spec.ts';
assert.ok(readFileSync(join(source, test)).equals(readFileSync(join(artifacts, 'r3300-standalone-3320-b', test))));
mkdirSync(root);
for (const file of manifest.files) { assert.ok(!file.startsWith('/') && !file.split('/').includes('..')); mkdirSync(dirname(join(root, file)), { recursive: true }); copyFileSync(join(source, file), join(root, file)); }
symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
const preserved = [];
for (const file of [join(authors, name + '.json'), join(authors, name + '.log'), original.candidateFiles,
  ...(is713 ? [join(authors, 'automation-fallback-red712.json'), join(authors, 'automation-fallback-red712.log')] : []),
  join(artifacts, 'r3300-standalone-3320-b/test.log'), join(artifacts, 'r3300-standalone-3320-b/receipt.json')]) {
  const target = join(root, 'preserved-' + preserved.length + '-' + file.split('/').at(-1)); copyFileSync(file, target);
  preserved.push({ original: file, copy: target, mtime_ms: statSync(file).mtimeMs });
}
const candidate = join(root, 'candidate.json');
writeFileSync(candidate, JSON.stringify({ source, files: manifest.files, tests: ['tests/nonfrontend-conformance/W6-remediation-standalone-drain.spec.ts', test],
  available_bytes_before: available, source_bytes: manifest.files.reduce((n, f) => n + statSync(join(root, f)).size, 0),
  profile: 'Exact sparse frozen author files;selected consumer/original tests only;borrowed deps read-only;W5 native provider independently belongs W4' }, null, 2) + '\n');
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
  TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out'), W5_ARTIFACT_ROOT: join(root, 'owned') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR', 'W5_ARTIFACT_ROOT']) mkdirSync(env[key]);
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', ...JSON.parse(read(candidate)).tests];
const beforeRun = gate(), started = new Date().toISOString(), result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 * 1024 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n'), counts = {};
for (const line of lines) { const m = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (m) counts[m[1]] = Number(m[2]); }
const drift = manifest.files.filter(f => !readFileSync(join(source, f)).equals(readFileSync(join(root, f))));
for (const p of preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const receipt = { run_id: is713 ? 'W5-3520-fallback-713-a' : 'W5-3520-fallback-709-a', author: 'W5 independent W6 consumer reviewer', source, cwd: root, candidate, artifact,
  command: [process.execPath, ...args], started_at: started, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal,
  counts, passing: lines.filter(l => /^ok /.test(l)), failing: lines.filter(l => /^not ok /.test(l)), drift, preserved,
  available_bytes_before_run: beforeRun, tsx_cache_disabled: true, node: process.version, platform: process.platform, arch: process.arch,
  independent_disposition: 'PENDING_W5_W6_CONSUMER_REVIEW', w5_provider_independent_acceptance: false,
  windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
assert.equal(result.status, 0); assert.deepEqual(counts, { tests: is713 ? 7 : 6, pass: is713 ? 7 : 6, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(drift, []);
