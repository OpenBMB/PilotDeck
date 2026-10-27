import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const specs = {
  'web-profile-813': { count: 4, tests: ['W6-remediation-web-profile.spec.mjs'], retain: [] },
  'sdk-concurrent-818': { count: 8, tests: ['W6-remediation-sdk-concurrent-return.spec.ts', 'W6-remediation-sdk-mirror-return.spec.ts',
    'W6-remediation-sdk-dispose.spec.ts', 'W6-remediation-sdk-stream-release.spec.ts'], retain: ['sdk-concurrent-806.json', 'sdk-concurrent-806.log', 'sdk-concurrent-806/candidate.json'] },
  'gateway-qq-825': { count: 6, tests: ['W6-remediation-qq-send-drain.spec.ts'], retain: ['gateway-qq-red821.json', 'gateway-qq-red821.log', 'gateway-qq-red821/candidate.json'] },
  'gateway-qq-original-825': { source: 'gateway-qq-825', count: 5, original: true, tests: ['W6-remediation-qq-send-drain.spec.ts'], retain: ['gateway-qq-red821.json', 'gateway-qq-red821.log', 'gateway-qq-red821/candidate.json'] },
};
const id = process.argv[2], spec = specs[id]; assert.ok(spec);
const source = join(base, spec.source ?? id), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r4390-' + id + '-a';
const read = p => readFileSync(p, 'utf8'), json = p => JSON.parse(read(p));
function gate() { const d = statfsSync(cwd), n = d.bavail * d.bsize; assert.ok(n >= 10 * 1024 ** 3); return n; }
const available = gate(); assert.ok(!existsSync(root));
const author = json(source + '.json'), manifest = json(author.candidateFiles);
assert.equal(author.exit, 0); assert.equal(author.cwd, source); assert.equal(manifest.candidate, source);
const tests = spec.tests.map(f => 'tests/nonfrontend-conformance/' + f); for (const f of tests) assert.ok(manifest.files.includes(f));
if (id === 'sdk-concurrent-818') {
  const fixture = tests[0]; assert.ok(readFileSync(join(base, 'sdk-concurrent-806', fixture)).equals(readFileSync(join(source, fixture))));
  assert.ok(read(join(base, 'sdk-concurrent-806.log')).includes('# fail 2'));
}
if (id === 'gateway-qq-825') {
  const raw = read(join(source, tests[0]));
  assert.ok(raw.includes("t.mock.method(globalThis, 'fetch'")); assert.ok(raw.includes("t.mock.method(QQBotGateway.prototype, 'connect'"));
  assert.ok(read(join(base, 'gateway-qq-red821.log')).includes('# fail 5'));
  assert.ok(readFileSync(join(base, 'gateway-qq-red821/src/adapters/channel/qq/qqbot-gateway.ts'))
    .equals(readFileSync(join(source, 'src/adapters/channel/qq/qqbot-gateway.ts'))));
}
mkdirSync(root);
for (const file of manifest.files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(root, file)), { recursive: true }); copyFileSync(join(source, file), join(root, file));
}
symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
if (spec.original) copyFileSync(join(base, 'gateway-qq-red821', tests[0]), join(root, tests[0]));
const preserved = [];
for (const file of [source + '.json', source + '.log', author.candidateFiles, ...spec.retain.map(p => join(base, p))]) {
  const copy = join(root, 'preserved-' + preserved.length); copyFileSync(file, copy); preserved.push({ original: file, copy, mtime_ms: statSync(file).mtimeMs });
}
const candidate = join(root, 'candidate.json'); writeFileSync(candidate, JSON.stringify({ source, files: manifest.files, tests,
  scope: 'Exact dispatched frozen candidate;selected affected named controls only;no shared build', available_bytes_before: available }, null, 2) + '\n');
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', W6_ARTIFACT_ROOT: join(root, 'owned'), W5_ARTIFACT_ROOT: join(root, 'owned'),
  TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
let protocol_generator;
if (id === 'sdk-concurrent-818') {
  gate(); const result = spawnSync(process.execPath, ['packages/sdk/scripts/generate-tool-protocol.mjs'], { cwd: root, env, encoding: 'utf8', timeout: 30000 });
  writeFileSync(join(root, 'protocol-generator.log'), (result.stdout ?? '') + (result.stderr ?? ''));
  protocol_generator = { exit_code: result.status, log: join(root, 'protocol-generator.log'), output_scope: join(root, 'packages/sdk/generated/tool-protocol') };
  assert.equal(result.status, 0);
}
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', ...tests], before = gate(), started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 45000, maxBuffer: 3 * 1024 * 1024 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n'), counts = {};
for (const line of lines) { const m = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (m) counts[m[1]] = Number(m[2]); }
for (const p of preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const receipt = { run_id: 'W5-4390-' + id + '-a', author: 'W5 nonauthor reviewer', source, cwd: root, candidate, artifact, command: [process.execPath, ...args],
  started_at: started, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal, error: result.error?.message, counts,
  passing: lines.filter(l => /^ok /.test(l)), failing: lines.filter(l => /^not ok /.test(l)), preserved, protocol_generator,
  drift: manifest.files.filter(f => !(spec.original && f === tests[0]) && !readFileSync(join(source, f)).equals(readFileSync(join(root, f)))),
  original_test_overlay: spec.original ? { source: join(base, 'gateway-qq-red821', tests[0]), file: tests[0], exact_equal: readFileSync(join(base, 'gateway-qq-red821', tests[0])).equals(readFileSync(join(root, tests[0]))) } : undefined,
  current_drift: manifest.files.filter(f => !existsSync(join(cwd, f)) || !readFileSync(join(cwd, f)).equals(readFileSync(join(root, f)))),
  available_bytes_before_run: before, independent_disposition: 'PENDING_EXACT_FROZEN_REVIEW',
  scope: id === 'web-profile-813' ? 'W6 Web consumer only;W1 producer API acceptance reserved to W7' : id.startsWith('gateway-qq-') ? 'Controlled original HTTP functions/fetch fixtures;no real channel send' : 'Controlled original public SDK query/transport/store',
  windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
assert.equal(result.status, 0); assert.deepEqual(counts, { tests: spec.count, pass: spec.count, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(receipt.drift, []);
