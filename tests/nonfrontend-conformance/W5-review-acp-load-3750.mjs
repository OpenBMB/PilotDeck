import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join } from 'node:path';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const source = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/acp-load-admission-735';
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3750-acp-load-735-a';
function gate() { const s = statfsSync(cwd), bytes = s.bavail * s.bsize; assert.ok(bytes >= 10 * 1024 ** 3); return bytes; }
const available = gate(); assert.ok(!existsSync(root));
const read = f => readFileSync(f, 'utf8');
const author = JSON.parse(read(source + '.json')), manifest = JSON.parse(read(author.candidateFiles));
assert.equal(author.exit, 0); assert.equal(manifest.candidate, source); assert.equal(manifest.files.length, 11);
mkdirSync(root);
for (const f of manifest.files) {
  assert.ok(!f.startsWith('/') && !f.split('/').includes('..'));
  mkdirSync(dirname(join(root, f)), { recursive: true }); copyFileSync(join(source, f), join(root, f));
}
symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
const preserved = [];
for (const f of [source + '.json', source + '.log', author.candidateFiles,
  source.replace('admission-735', 'identity-red726') + '.json', source.replace('admission-735', 'identity-red726') + '.log',
  source.replace('admission-735', 'admission-red734') + '.json', source.replace('admission-735', 'admission-red734') + '.log']) {
  const copy = join(root, 'preserved-' + preserved.length); copyFileSync(f, copy);
  preserved.push({ original: f, copy, mtime_ms: statSync(f).mtimeMs });
}
assert.ok(read(source.replace('admission-735', 'identity-red726') + '.log').includes('# pass 0'));
assert.ok(read(source.replace('admission-735', 'admission-red734') + '.log').includes('# pass 1'));
const candidate = join(root, 'candidate.json');
const tests = author.command.filter(a => /^tests\/.+\.spec\.ts$/.test(a)); assert.equal(tests.length, 3);
writeFileSync(candidate, JSON.stringify({ source, files: manifest.files, tests, available_bytes_before: available,
  profile: 'Exact frozen735 original seven load scenes;controlled owner;no real editor/model/tool/MCP effect' }, null, 2) + '\n');
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', W6_ARTIFACT_ROOT: join(root, 'owned'),
  TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const k of ['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[k]);
const args = author.command.slice(1), before = gate(), started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 45000, maxBuffer: 2 * 1024 * 1024 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n'), counts = {};
for (const line of lines) { const m = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (m) counts[m[1]] = Number(m[2]); }
const drift = manifest.files.filter(f => !readFileSync(join(source, f)).equals(readFileSync(join(root, f))));
for (const p of preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const receipt = { run_id: 'W5-3750-acp-load-735-a', source, cwd: root, candidate, artifact, command: [process.execPath, ...args],
  started_at: started, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal, counts,
  passing: lines.filter(l => /^ok /.test(l)), failing: lines.filter(l => /^not ok /.test(l)), drift, preserved,
  current_drift: manifest.files.filter(f => !existsSync(join(cwd, f)) || !readFileSync(join(cwd, f)).equals(readFileSync(join(root, f)))),
  available_bytes_before_run: before, node: process.version, platform: process.platform, arch: process.arch,
  independent_disposition: 'PENDING_W5_FROZEN735_REVIEW', windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
assert.equal(result.status, 0); assert.deepEqual(counts, { tests: 7, pass: 7, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(drift, []);
