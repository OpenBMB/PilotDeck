import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join } from 'node:path';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation', source = join(base, 'sdk-mirror-770');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r4170-sdk-mirror-770-a';
const read = p => readFileSync(p, 'utf8');
function gate() { const d = statfsSync(workspace), bytes = d.bavail * d.bsize; assert.ok(bytes >= 10 * 1024 ** 3); return bytes; }
const available = gate(), author = JSON.parse(read(source + '.json')), manifest = JSON.parse(read(author.candidateFiles));
assert.equal(author.exit, 0); assert.equal(manifest.files.length, 17); assert.ok(!existsSync(root)); mkdirSync(root);
for (const file of manifest.files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(root, file)), { recursive: true }); copyFileSync(join(source, file), join(root, file));
}
symlinkSync(join(workspace, 'node_modules'), join(root, 'node_modules'));
const preserved = [];
for (const file of [source + '.json', source + '.log', author.candidateFiles, ...['sdk-types771.json', 'sdk-types771.log', 'sdk-mirror-768.json', 'sdk-mirror-768.log', 'sdk-types769.json', 'sdk-types769.log'].map(name => join(base, name))]) {
  const copy = join(root, 'preserved-' + preserved.length); copyFileSync(file, copy); preserved.push({ original: file, copy, mtime_ms: statSync(file).mtimeMs });
}
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', W6_ARTIFACT_ROOT: join(root, 'owned'), W5_ARTIFACT_ROOT: join(root, 'owned'),
  TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const build = spawnSync(process.execPath, ['packages/sdk/scripts/generate-tool-protocol.mjs'], { cwd: root, env, encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024 });
writeFileSync(join(root, 'protocol-generator.log'), (build.stdout ?? '') + (build.stderr ?? '')); assert.equal(build.status, 0);
const args = author.command.slice(1), before = gate(), started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 45000, maxBuffer: 2 * 1024 * 1024 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n'), counts = {};
for (const line of lines) { const m = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (m) counts[m[1]] = Number(m[2]); }
for (const p of preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const candidate = join(root, 'candidate.json'); writeFileSync(candidate, JSON.stringify({ source, files: manifest.files, available_bytes_before: available,
  scope: 'Exact17 frozen runtime inputs;unchanged original generator emits three W3 files in W5 candidate only;no shared build' }, null, 2) + '\n');
const receipt = { run_id: 'W5-4170-sdk-mirror-770-a', author: 'W5 nonauthor reviewer', source, cwd: root, candidate, artifact,
  command: [process.execPath, ...args], started_at: started, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal,
  counts, passing: lines.filter(l => /^ok /.test(l)), failing: lines.filter(l => /^not ok /.test(l)), preserved,
  drift: manifest.files.filter(f => !readFileSync(join(source, f)).equals(readFileSync(join(root, f)))),
  current_drift: manifest.files.filter(f => !readFileSync(join(workspace, f)).equals(readFileSync(join(root, f)))),
  protocol_generator: { exit_code: build.status, log: join(root, 'protocol-generator.log'), output_scope: join(root, 'packages/sdk/generated/tool-protocol'),
    sources: ['errors.ts', 'resultFields.ts', 'projectedResult.ts'].map(f => 'src/tool/protocol/' + f) },
  available_bytes_before_run: before, node: process.version, platform: process.platform, arch: process.arch,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
assert.equal(result.status, 0); assert.deepEqual(counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(receipt.drift, []);
