import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statfsSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const acp = process.argv[2] === 'acp-current-704';
const load = process.argv[2] === 'acp-load-720';
const wire = process.argv[2] === 'acp-tool-wire-723';
assert.ok(process.argv[2] === undefined || acp || load || wire);
const source = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/' + (wire ? 'acp-tool-wire-723' : load ? 'acp-load-720' : acp ? 'acp-current-704' : 'automation-native-generation-717');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/' + (wire ? 'r3670-acp-tool-wire-723-a' : load ? 'r3650-acp-load-720-a' : acp ? 'r3560-acp-current-704-a' : 'r3560-native-generation-717-a');
function gate() { const s = statfsSync(cwd), bytes = s.bavail * s.bsize; assert.ok(bytes >= 10 * 1024 ** 3); return bytes; }
const available = gate(); assert.ok(!existsSync(root));
const receipt = JSON.parse(readFileSync(source + '.json', 'utf8'));
const manifest = JSON.parse(readFileSync(receipt.candidateFiles, 'utf8')); assert.equal(receipt.exit, 0); assert.equal(manifest.candidate, source);
mkdirSync(root);
for (const file of manifest.files) { assert.ok(!file.startsWith('/') && !file.split('/').includes('..')); mkdirSync(dirname(join(root, file)), { recursive: true }); copyFileSync(join(source, file), join(root, file)); }
symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
const preserved = [];
for (const file of [source + '.json', source + '.log', receipt.candidateFiles]) {
  const copy = join(root, 'preserved-' + preserved.length); copyFileSync(file, copy); preserved.push({ original: file, copy, mtime_ms: statSync(file).mtimeMs });
}
const test = wire ? 'tests/nonfrontend-conformance/W6-remediation-acp-tool-wire.spec.ts' : load ? 'tests/cli/D-feature-acp-load-resources.spec.ts' : acp ? 'tests/adapters/acp/E-phase4-gateway-adapter.spec.ts' : 'tests/nonfrontend-conformance/W6-remediation-standalone-drain.spec.ts';
const pattern = acp || load || wire ? receipt.command.find(arg => arg.startsWith('--test-name-pattern=')).slice('--test-name-pattern='.length)
  : '^W6 standalone native replacement drains distinct old handles and leaves new generation usable$';
const candidate = join(root, 'candidate.json');
writeFileSync(candidate, JSON.stringify({ source, files: manifest.files, tests: [test], available_bytes_before: available,
  profile: wire ? 'Exact sparse frozen723; two actual adapter/projector/stdio scenes; controlled Gateway facts; no model/tool/editor effect'
    : load ? 'Exact sparse frozen720; one unchanged original host load; no native editor/tool/model/process effect'
    : acp ? 'Exact sparse frozen704; five unchanged ACP original assertions; old whole11 red remains separate'
    : 'Exact sparse frozen717; one independent consumer assertion; W5 provider acceptance remains W4-owned' }, null, 2) + '\n');
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', W6_ARTIFACT_ROOT: join(root, 'owned'),
  TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', '--test-name-pattern=' + pattern, test];
const before = gate(), started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 45000, maxBuffer: 2 * 1024 * 1024 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n'), counts = {};
for (const line of lines) { const m = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (m) counts[m[1]] = Number(m[2]); }
const drift = manifest.files.filter(f => !readFileSync(join(source, f)).equals(readFileSync(join(root, f))));
for (const p of preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const output = { run_id: wire ? 'W5-3670-acp-tool-wire-723-a' : load ? 'W5-3650-acp-load-720-a' : acp ? 'W5-3560-acp-current-704-a' : 'W5-3560-native-generation-717-a', source, cwd: root, candidate, artifact, command: [process.execPath, ...args],
  started_at: started, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal, counts,
  passing: lines.filter(l => /^ok /.test(l)), failing: lines.filter(l => /^not ok /.test(l)), drift, preserved,
  available_bytes_before_run: before, node: process.version, platform: process.platform, arch: process.arch,
  independent_disposition: 'PENDING_W5_W6_CONSUMER_REVIEW', w5_provider_independent_acceptance: false,
  windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(output, null, 2) + '\n'); console.log(JSON.stringify(output));
const expected = wire ? 2 : acp ? 5 : 1;
assert.equal(result.status, 0); assert.deepEqual(counts, { tests: expected, pass: expected, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(drift, []);
