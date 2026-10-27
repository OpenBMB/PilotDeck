import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const author = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = f => readFileSync(f, 'utf8');
function gate() { const s = statfsSync(artifacts), bytes = s.bavail * s.bsize; assert.ok(bytes >= 10 * 1024 ** 3); return bytes; }
for (const [name, expected] of [['a2a-owner-698', 4], ['a2a-http-ack-699', 3]]) {
  const before = gate(), source = join(author, name), root = join(artifacts, 'r3400-' + name + '-a');
  assert.ok(!existsSync(root));
  const original = JSON.parse(read(join(author, name + '.json'))), manifest = JSON.parse(read(original.candidateFiles));
  assert.equal(original.exit, 0); assert.equal(manifest.candidate, source);
  assert.equal(manifest.files.length, new Set(manifest.files).size);
  const tests = original.command.filter(f => f.startsWith('tests/'));
  for (const file of manifest.files) assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(root);
  for (const file of manifest.files) { mkdirSync(dirname(join(root, file)), { recursive: true }); copyFileSync(join(source, file), join(root, file)); }
  symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
  const preserved = [];
  for (const file of [join(author, name + '.json'), join(author, name + '.log'), original.candidateFiles]) {
    const target = join(root, file.endsWith('candidate.json') ? 'author-candidate.json' : 'author-' + file.split('/').at(-1));
    copyFileSync(file, target); preserved.push({ original: file, copy: target, mtime_ms: statSync(file).mtimeMs });
  }
  const candidate = join(root, 'candidate.json');
  writeFileSync(candidate, JSON.stringify({ source, files: manifest.files, tests, available_bytes_before: before,
    source_bytes: manifest.files.reduce((n, f) => n + statSync(join(root, f)).size, 0),
    current_drift: manifest.files.filter(f => !existsSync(join(cwd, f)) || !readFileSync(join(cwd, f)).equals(readFileSync(join(root, f)))),
    profile: 'Exact author sparse emitted-runtime manifest copied;no full tree/dist;borrowed dependencies read-only' }, null, 2) + '\n');
  const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
    TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
  delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
  for (const key of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
  const args = original.command.slice(1), availableBeforeRun = gate(), started = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024 });
  const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
  const lines = (result.stdout ?? '').split('\n'), counts = {};
  for (const l of lines) { const m = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(l); if (m) counts[m[1]] = Number(m[2]); }
  const drift = manifest.files.filter(f => !readFileSync(join(source, f)).equals(readFileSync(join(root, f))));
  for (const p of preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
  const receipt = { run_id: 'W5-3400-' + name + '-a', author: 'W5', source, cwd: root, candidate, artifact,
    command: [process.execPath, ...args], started_at: started, finished_at: new Date().toISOString(), exit_code: result.status,
    signal: result.signal, error: result.error?.message, counts, passing: lines.filter(l => /^ok /.test(l)), failing: lines.filter(l => /^not ok /.test(l)),
    drift, preserved, owned_temp_entries: readdirSync(env.TMPDIR), owned_home_entries: readdirSync(env.PILOT_HOME), available_bytes_before_run: availableBeforeRun,
    tsx_cache_disabled: true, node: process.version, platform: process.platform, arch: process.arch,
    independent_disposition: 'PENDING_W5_REVIEW', windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
  writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
  assert.equal(result.status, 0); assert.deepEqual(counts, { tests: expected, pass: expected, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(drift, []);
}
