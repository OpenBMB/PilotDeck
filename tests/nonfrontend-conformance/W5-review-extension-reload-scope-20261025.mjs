import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const authorBase = join(base, 'W6/remediation/extension-reload-scope-20261025');
const author = join(authorBase, 'PilotDeck'), manifest = join(author, 'candidate-manifest.json');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const files = json(manifest).files;
assert.equal(files.length, 868); assert.equal(json(join(authorBase, 'receipt.json')).passed, 1);
const prefix = join(base, 'W6/remediation/mcp-native-gateway-active-tool-generation3-20261025/PilotDeck');
const prefixFiles = json(join(prefix, 'candidate-manifest.json')).files;
const prefixComparison = {
  added: files.filter(file => !prefixFiles.includes(file)),
  removed: prefixFiles.filter(file => !files.includes(file)),
  changed: files.filter(file => prefixFiles.includes(file) && !readFileSync(join(author, file)).equals(readFileSync(join(prefix, file)))),
};
assert.deepEqual(prefixComparison.changed, ['src/agent/modules/protocol.ts', 'src/composition/HttpModuleClient.ts',
  'src/composition/publicHostRuntimeAdapter.ts', 'src/telemetry/collector.ts', 'src/telemetry/sender.ts']);
const root = join(base, 'W5/private-extension-reload-scope-independent-20261025'), candidate = join(root, 'candidate');
const free = () => { const s = statfsSync(workspace); return s.bavail * s.bsize; };
assert.ok(free() >= 10 * 1024 ** 3); assert.equal(existsSync(root), false);
const preserved = [...files.map(file => join(author, file)), manifest, join(authorBase, 'receipt.json'),
  join(authorBase, 'extension-reload-scope-20261025.log'), join(authorBase, 'runtime/extension-reload-scope/evidence.json')]
  .map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  assert.ok(!file.startsWith('ui/') && !file.startsWith('apps/'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file));
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ author, candidate, files, prefixComparison,
  borrowed_dependencies: join(workspace, 'node_modules') }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' };
delete env.NODE_OPTIONS;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out', W6_ARTIFACT_ROOT: 'runtime' })) {
  env[key] = join(root, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR;
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=20000',
  'tests/nonfrontend-conformance/W6-extension-reload-scope.spec.mjs'];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 30000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(root, 'test.log'); writeFileSync(artifact, log);
const counts = {};
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const evidencePath = join(env.W6_ARTIFACT_ROOT, 'extension-reload-scope/evidence.json');
const evidence = existsSync(evidencePath) ? json(evidencePath) : null;
const drift = files.filter(file => !readFileSync(join(candidate, file)).equals(readFileSync(join(author, file))));
const current_drift = files.filter(file => !existsSync(join(workspace, file)) || !readFileSync(join(workspace, file)).equals(readFileSync(join(candidate, file))));
const author_changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || item.mtime_ms !== statSync(item.file).mtimeMs).map(item => item.file);
const receipt = { run_id: 'W5-W6-EXTENSION-RELOAD-SCOPE-INDEPENDENT-20261025', started_at, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, artifact, candidate: join(root, 'candidate.json'),
  counts, passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)), evidence_path: evidencePath, evidence,
  source_files: files.length, prefixComparison, drift, current_drift, author_changed,
  preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })), free_bytes_after: free(),
  boundary: 'Only actual Gateway reloadExtensions deferred receipt and native old-project-scope suffix. Previously reviewed active-tool prefix not rerun. Direct registry recreate with original disposer, controlled non-executing model/loop and cooperative stdio EOF. No SessionRouter replacement, active turn, plugin staging/retirement, provider execution, durable activation journal, hostile process tree or cross-OS claim.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', single_serial_runner: true };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ counts, source_files: files.length, prefixComparison, drift, current_drift, author_changed, evidence }));
assert.equal(result.status, 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(evidence.activation, { reloaded: true, changedPaths: ['.pilotdeck/mcp.json'],
  activation: { status: 'deferred', restartRequired: false, deferredUntil: 'next-runtime' } });
assert.notEqual(evidence.projectGenerations.old, evidence.projectGenerations.replacement);
assert.deepEqual(evidence.held, { oldState: 'draining', oldProjectLeases: 1, replacementProjectLeases: 0,
  loopAssemblies: 1, oldPidLive: true, replacementReady: false });
assert.equal(evidence.afterReload.oldState, 'disposed'); assert.equal(evidence.afterReload.oldProjectLeases, 0);
assert.equal(evidence.afterReload.oldRuntimeState, 'disposed'); assert.equal(evidence.afterReload.loopAssemblies, 2);
assert.deepEqual(evidence.final, { replacementState: 'disposed', replacementProjectLeases: 0, pidsLive: [false, false], modelCalls: 0 });
assert.deepEqual(drift, []); assert.deepEqual(author_changed, []);
