import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join } from 'node:path';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation', source = join(base, 'gateway-close-749');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r4210-gateway-close-749-a';
const read = p => readFileSync(p, 'utf8');
function gate() { const d = statfsSync(workspace), bytes = d.bavail * d.bsize; assert.ok(bytes >= 10 * 1024 ** 3); return bytes; }
const available = gate(), author = JSON.parse(read(source + '.json')), manifest = JSON.parse(read(author.candidateFiles));
assert.equal(author.exit, 0); assert.equal(manifest.files.length, 586); assert.ok(!existsSync(root)); mkdirSync(root);
for (const file of manifest.files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(root, file)), { recursive: true }); copyFileSync(join(source, file), join(root, file));
}
symlinkSync(join(workspace, 'node_modules'), join(root, 'node_modules'));
const preserved = [];
for (const file of [source + '.json', source + '.log', author.candidateFiles,
  ...['gateway-close-red748.json', 'gateway-close-red748.log', 'gateway-types750.json', 'gateway-types750.log', 'gateway-types751.json', 'gateway-types751.log'].map(name => join(base, name)),
  join(base, 'gateway-close-red748/src/gateway/client/InProcessGateway.ts'), join(base, 'gateway-close-red748/tests/nonfrontend-conformance/W6-remediation-gateway-close-identity.spec.ts')]) {
  const copy = join(root, 'preserved-' + preserved.length); copyFileSync(file, copy); preserved.push({ original: file, copy, mtime_ms: statSync(file).mtimeMs, bytes: statSync(file).size });
}
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', W6_ARTIFACT_ROOT: join(root, 'owned'), W5_ARTIFACT_ROOT: join(root, 'owned'),
  TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', 'tests/nonfrontend-conformance/W6-remediation-gateway-close-identity.spec.ts'];
const before = gate(), started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 30000, maxBuffer: 2 * 1024 * 1024 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n'), counts = {};
for (const line of lines) { const m = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (m) counts[m[1]] = Number(m[2]); }
for (const p of preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); assert.equal(statSync(p.original).size, p.bytes); }
const candidate = join(root, 'candidate.json'); writeFileSync(candidate, JSON.stringify({ source, files: manifest.files, available_bytes_before: available,
  scope: 'Exact586 frozen author inputs;only two original close identity cases executed;borrowed dependencies,no build' }, null, 2) + '\n');
const receipt = { run_id: 'W5-4210-gateway-close-749-a', author: 'W5 nonauthor reviewer', source, cwd: root, candidate, artifact,
  command: [process.execPath, ...args], started_at: started, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal,
  counts, passing: lines.filter(l => /^ok /.test(l)), failing: lines.filter(l => /^not ok /.test(l)), preserved,
  drift: manifest.files.filter(f => !readFileSync(join(source, f)).equals(readFileSync(join(root, f)))),
  current_drift: manifest.files.filter(f => !readFileSync(join(workspace, f)).equals(readFileSync(join(root, f)))),
  available_bytes_before_run: before, node: process.version, platform: process.platform, arch: process.arch,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
assert.equal(result.status, 0); assert.deepEqual(counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(receipt.drift, []); assert.deepEqual(receipt.current_drift, []);
