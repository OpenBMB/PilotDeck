import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const specs = {
  'gateway-projection-756': { count: 2, retain: ['gateway-projection-754.json', 'gateway-projection-754.log', 'gateway-types755.json', 'gateway-types755.log', 'gateway-types757.json', 'gateway-types757.log'] },
  'a2a-server-append-762': { count: 1, retain: ['a2a-server-append-759.json', 'a2a-server-append-759.log', 'a2a-server-append-760.json', 'a2a-server-append-760.log', 'a2a-types761.json', 'a2a-types761.log', 'a2a-types763.json', 'a2a-types763.log'] },
  'telemetry-queue-765': { count: 3, retain: ['telemetry-types766.json', 'telemetry-types766.log'] },
};
const [id] = process.argv.slice(2), spec = specs[id]; assert.ok(spec);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const source = join(base, id), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3940-' + id + '-a';
const read = p => readFileSync(p, 'utf8');
function gate() { const d = statfsSync(workspace), n = d.bavail * d.bsize; assert.ok(n >= 10 * 1024 ** 3); return n; }
const available = gate(); assert.ok(!existsSync(root));
const author = JSON.parse(read(source + '.json')), manifest = JSON.parse(read(author.candidateFiles));
assert.equal(author.exit, 0); assert.equal(author.cwd, source); assert.equal(manifest.candidate, source);
assert.ok(author.command.includes('--test-concurrency=1'));
mkdirSync(root);
for (const file of manifest.files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(root, file)), { recursive: true }); copyFileSync(join(source, file), join(root, file));
}
symlinkSync(join(workspace, 'node_modules'), join(root, 'node_modules'));
const preserved = [];
for (const file of [source + '.json', source + '.log', author.candidateFiles, ...spec.retain.map(p => join(base, p))]) {
  const copy = join(root, 'preserved-' + preserved.length); copyFileSync(file, copy);
  preserved.push({ original: file, copy, mtime_ms: statSync(file).mtimeMs });
}
const candidate = join(root, 'candidate.json');
writeFileSync(candidate, JSON.stringify({ source, files: manifest.files, tests: author.command.filter(p => /^tests\/.+\.spec\.ts$/.test(p)), available_bytes_before: available,
  scope: 'Exact author sparse emitted-runtime closure;read-only borrowed workspace dependencies;not current whole tree' }, null, 2) + '\n');
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', W6_ARTIFACT_ROOT: join(root, 'owned'), W5_ARTIFACT_ROOT: join(root, 'owned'),
  TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const args = author.command.slice(1), before = gate(), started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 45000, maxBuffer: 2 * 1024 * 1024 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n'), counts = {};
for (const line of lines) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
for (const p of preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const receipt = { run_id: 'W5-3940-' + id + '-a', author: 'W5 nonauthor reviewer', source, cwd: root, candidate, artifact, command: [process.execPath, ...args],
  started_at: started, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal, error: result.error?.message, counts,
  passing: lines.filter(l => /^ok /.test(l)), failing: lines.filter(l => /^not ok /.test(l)), preserved,
  drift: manifest.files.filter(f => !readFileSync(join(source, f)).equals(readFileSync(join(root, f)))),
  current_drift: manifest.files.filter(f => !existsSync(join(workspace, f)) || !readFileSync(join(workspace, f)).equals(readFileSync(join(root, f)))),
  available_bytes_before_run: before, node: process.version, platform: process.platform, arch: process.arch,
  independent_disposition: 'PENDING_EXACT_FROZEN_REVIEW', windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
assert.equal(result.status, 0); assert.deepEqual(counts, { tests: spec.count, pass: spec.count, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(receipt.drift, []);
