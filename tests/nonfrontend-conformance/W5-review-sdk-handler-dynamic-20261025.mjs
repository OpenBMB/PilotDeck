import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const mode = process.argv[2]; assert.ok(['handler-drain', 'dynamic-mcp-close'].includes(mode));
const handler = mode === 'handler-drain', expected = handler ? 3 : 4;
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const name = 'sdk-' + (handler ? 'mcp-handler-drain' : mode);
const authorBase = join(base, 'W6/remediation', name + (handler ? '-fixed' : '') + '-20261025');
const author = join(authorBase, 'PilotDeck'), manifest = join(author, 'candidate-manifest.json');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const files = json(manifest).files; assert.equal(json(join(authorBase, 'receipt.json')).passed, expected);
const provenance = [manifest, join(authorBase, 'receipt.json'), join(authorBase, name + (handler ? '-fixed' : '') + '-20261025.log')];
let delta = [], red;
if (handler) {
  red = join(base, 'W6/remediation/sdk-mcp-handler-drain-red-20261025');
  assert.deepEqual(json(join(red, 'PilotDeck/candidate-manifest.json')).files, files);
  delta = files.filter(file => !readFileSync(join(author, file)).equals(readFileSync(join(red, 'PilotDeck', file))));
  assert.deepEqual(delta, ['packages/sdk/src/mcp-server.ts']);
  assert.equal(json(join(red, 'receipt.json')).passed, 0); assert.equal(json(join(red, 'receipt.json')).failed, 3);
  const controls = join(base, 'W6/remediation/sdk-mcp-handler-drain-controls-20261025');
  assert.equal(json(join(controls, 'receipt.json')).passed, 51);
  provenance.push(join(red, 'PilotDeck/candidate-manifest.json'), join(red, 'receipt.json'), join(red, 'sdk-mcp-handler-drain-red-20261025.log'),
    ...files.map(file => join(red, 'PilotDeck', file)), join(controls, 'receipt.json'), join(controls, 'sdk-mcp-handler-drain-controls-20261025.log'),
    join(base, 'W6/remediation/sdk-mcp-handler-drain-types-20261025/types-receipt.json'));
}
const root = join(base, 'W5/private-' + name + '-independent-20261025'), candidate = join(root, 'candidate');
const free = () => { const s = statfsSync(workspace); return s.bavail * s.bsize; };
assert.ok(free() >= 10 * 1024 ** 3); assert.equal(existsSync(root), false);
const preserved = [...new Set([...files.map(file => join(author, file)), ...provenance])]
  .map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file));
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ author, candidate, files, delta, borrowed_dependencies: join(workspace, 'node_modules') }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' }; delete env.NODE_OPTIONS;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out', W6_ARTIFACT_ROOT: 'runtime' })) {
  env[key] = join(root, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR;
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', `tests/nonfrontend-conformance/W6-${name}.spec.mjs`];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 25000, maxBuffer: 2 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(root, 'test.log'); writeFileSync(artifact, log);
const counts = {};
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const prefix = '# W6_SDK_' + (handler ? 'MCP_HANDLER_DRAIN ' : 'DYNAMIC_MCP_CLOSE ');
const observations = log.split('\n').filter(line => line.startsWith(prefix)).map(line => JSON.parse(line.slice(prefix.length)));
const drift = files.filter(file => !readFileSync(join(candidate, file)).equals(readFileSync(join(author, file))));
const current_drift = files.filter(file => !existsSync(join(workspace, file)) || !readFileSync(join(workspace, file)).equals(readFileSync(join(candidate, file))));
const author_changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || item.mtime_ms !== statSync(item.file).mtimeMs).map(item => item.file);
const receipt = { run_id: 'W5-W6-' + name.toUpperCase() + '-INDEPENDENT-20261025', started_at, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, artifact, candidate: join(root, 'candidate.json'),
  counts, passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)), observations, source_files: files.length, delta, drift, current_drift, author_changed,
  preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })), free_bytes_after: free(),
  author_controls_provenance_only: handler ? 51 : undefined,
  boundary: handler ? 'Three unchanged native HTTP tools/call controlled-handler schedules:success/rejection/real20ms timeout. Close aborts,shared repeated close waits original handler finally even after timeout response,and listener unreachable after release. No forced completion of abort-ignoring handler,remote compensation,arbitrary reentry/start/close schedules,installed package/type authority or full lifecycle.'
    : 'Four unchanged dynamic native MCP start/ack barriers with initialized Query and injected Gateway transport. Two owned listeners acquired/closed,borrowed stays live;stop/drain and exact late ack/refusal result only. No remote Gateway application/compensation,arbitrary overlap,hostile cleanup refusal,installed package/type authority or full lifecycle.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', single_serial_runner: true };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ mode, counts, observations, source_files: files.length, delta, drift, current_drift, author_changed }));
assert.equal(result.status, 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: expected, pass: expected, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(observations.length, expected); assert.deepEqual(drift, []); assert.deepEqual(author_changed, []);
