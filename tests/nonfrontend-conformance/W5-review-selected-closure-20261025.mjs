import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const authorBase = join(base, 'W6/remediation'), root = join(base, 'W5/private-selected-closure-independent-20261025');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const free = () => { const disk = statfsSync(workspace); return disk.bavail * disk.bsize; };
const configs = {
  'root-red': { id: 'selected-root-dependencies-red', pass: 0, fail: 1 },
  'root-fixed': { id: 'selected-root-dependencies-fixed', pass: 4, fail: 0 },
  'retention-red': { id: 'extension-stage-retention-red', pass: 0, fail: 2 },
  'retention-fixed': { id: 'extension-stage-retention-fixed', pass: 2, fail: 0 },
  dispatch: { id: 'session-selected-native-dispatch-fixture5', pass: 2, fail: 0 },
  turn: { id: 'session-selected-native-turn-fixture3', pass: 1, fail: 0 },
  cold: { id: 'session-selected-cold-resume-fixture2', pass: 1, fail: 0, cold: true },
  'project-between': { id: 'extension-project-native-turn-between-fixture3', pass: 1, fail: 0 },
  'project-active': { id: 'extension-project-native-turn-active-fixture3', pass: 1, fail: 0 },
  'project-between-env2': { id: 'extension-project-native-turn-between-fixture3', pass: 1, fail: 0, project: 'between' },
  'project-active-env2': { id: 'extension-project-native-turn-active-fixture3', pass: 1, fail: 0, project: 'active' },
  barriers: { id: 'session-selected-commit-barriers', pass: 2, fail: 0 },
  'activation-red': { id: 'extension-project-activation-red', pass: 3, fail: 1 },
  'activation-fixed': { id: 'extension-project-activation-fixed', pass: 4, fail: 0 },
  'project-lifecycle': { id: 'retired-runtime-failure-fixture3-controls', pass: 36, fail: 0 },
  'sdk-drain-integration': { id: 'sdk-mcp-drain-integration', pass: 2, fail: 0 },
  'format-resume': { id: 'session-selected-format-resume', pass: 1, fail: 0, cold: true, format: true },
  'migration-failure': { id: 'session-selected-migration-failure', pass: 1, fail: 0, cold: true, format: true, migrationFailure: true },
  'sdk-serial-red': { id: 'sdk-mcp-configuration-serial-red', pass: 0, fail: 2 },
  'sdk-serial-fixed': { id: 'sdk-mcp-configuration-serial-fixed', pass: 2, fail: 0 },
  'sdk-serial-controls': { id: 'sdk-mcp-configuration-serial-controls', pass: 2, fail: 0, authorPass: 15,
    pattern: '^SDK MCP serial queue preserves (cold-initialization|queued-close) admission and drain$' },
  'sdk-snapshot-red': { id: 'sdk-mcp-configuration-snapshot-red', pass: 0, fail: 2 },
  'sdk-snapshot-fixed': { id: 'sdk-mcp-configuration-snapshot-fixed', pass: 2, fail: 0 },
  'sdk-snapshot-controls': { id: 'sdk-mcp-configuration-snapshot-controls', pass: 4, fail: 0, authorPass: 17,
    pattern: '^SDK (Query serializes overlapping MCP configuration|MCP serial queue preserves)' },
  'sdk-resource-red': { id: 'sdk-resource-mcp-admission-fixture2-red', pass: 0, fail: 3 },
  'sdk-resource-fixed': { id: 'sdk-resource-mcp-admission-fixture2-fixed', pass: 3, fail: 0 },
  'sdk-resource-controls': { id: 'sdk-resource-mcp-admission-fixture2-controls', pass: 2, fail: 0, authorPass: 19,
    pattern: '^SDK MCP configuration snapshots admitted descriptors' },
  'sdk-resource-lifecycle-red': { id: 'sdk-resource-mcp-lifecycle-red', pass: 0, fail: 4 },
  'sdk-resource-lifecycle-fixed': { id: 'sdk-resource-mcp-lifecycle-fixed', pass: 4, fail: 0 },
  'sdk-resource-lifecycle-controls': { id: 'sdk-resource-mcp-lifecycle-controls', pass: 3, fail: 0, authorPass: 22,
    pattern: '^SDK resource MCP (identity-snapshot|strict-snapshot|closed-admission)' },
  'sdk-resource-stop-red': { id: 'sdk-resource-mcp-stop-suffix-red', pass: 2, fail: 1 },
  'sdk-resource-stop-fixed': { id: 'sdk-resource-mcp-stop-suffix-fixed', pass: 3, fail: 0 },
  'sdk-resource-stop-controls': { id: 'sdk-resource-mcp-stop-suffix-controls', pass: 4, fail: 0, authorPass: 26,
    pattern: '^SDK resource MCP (starting|acknowledgment) (close|successor)' },
  'sdk-store-red': { id: 'sdk-store-admission-red', pass: 0, fail: 2 },
  'sdk-store-fixed': { id: 'sdk-store-admission-fixed', pass: 2, fail: 0 },
  'sdk-store-controls': { id: 'sdk-store-admission-controls', pass: 1, fail: 0, authorPass: 27,
    pattern: '^SDK mirror delete is ordered after an admitted append on the same store and cannot resurrect deleted data$' },
  'sdk-store-versions': { id: 'sdk-store-admission-versions', pass: 3, fail: 0 },
  'sdk-store-read-red': { id: 'sdk-store-read-admission-red', pass: 0, fail: 3 },
  'sdk-store-read-fixed': { id: 'sdk-store-read-admission-fixed', pass: 3, fail: 0 },
  'sdk-store-read-controls': { id: 'sdk-store-read-admission-controls', pass: 6, fail: 0 },
  'sdk-store-batch-red': { id: 'sdk-store-batch-admission-red', pass: 0, fail: 2 },
  'sdk-store-batch-fixed': { id: 'sdk-store-batch-admission-fixed', pass: 2, fail: 0 },
  'sdk-store-batch-controls': { id: 'sdk-store-batch-admission-controls', pass: 3, fail: 0, authorPass: 12,
    selectedTests: ['tests/nonfrontend-conformance/W6-sdk-store-batch-controls.spec.mjs'] },
  'sdk-store-batch-size-red': { id: 'sdk-store-batch-size-red', pass: 0, fail: 6 },
  'sdk-store-batch-size-fixed': { id: 'sdk-store-batch-size-fixed', pass: 6, fail: 0 },
  'sdk-store-batch-size-controls': { id: 'sdk-store-batch-size-controls', pass: 7, fail: 0 },
  'sdk-native-mirror': { id: 'sdk-native-mirror-isolation-fixture2', pass: 1, fail: 0, nativeMirror: true },
  'sdk-native-final-barrier': { id: 'sdk-native-final-barrier', pass: 2, fail: 0 },
  'sdk-native-final-barrier-fixture2': { id: 'sdk-native-final-barrier', pass: 2, fail: 0, frozenProtocol: true },
  'sdk-native-final-barrier-fixture3': { id: 'sdk-native-final-barrier', pass: 2, fail: 0, frozenProtocol: true,
    shortRoot: 'sdk-final-barrier-fixture3' },
  'sdk-native-request-receipts': { id: 'sdk-native-request-receipts-fixture2', pass: 1, fail: 0, frozenProtocol: true,
    shortRoot: 'sdk-native-receipts-independent' },
  'sdk-native-reconnect': { id: 'sdk-native-chain', pass: 1, fail: 0, authorPass: 2, frozenProtocol: true,
    shortRoot: 'sdk-reconnect-independent', sdkArtifacts: true,
    selectedTests: ['tests/sdk/E-phase2-steer-reconnect.spec.ts'] },
  'fork-tool-pair-red': { id: 'fork-tool-pair-predecessor', pass: 0, fail: 3 },
  'fork-tool-pair-fixed': { id: 'fork-tool-pair-fixed2', pass: 3, fail: 0 },
  'fork-tool-pair-controls': { id: 'fork-tool-pair-controls5', pass: 2, fail: 0, authorPass: 12,
    selectedTests: ['tests/nonfrontend-conformance/W6-fork-tool-pair-controls.spec.mjs'] },
  'fork-input-red': { id: 'fork-input-admission-red', pass: 0, fail: 2 },
  'fork-input-fixed': { id: 'fork-input-admission-fixed', pass: 2, fail: 0 },
  'fork-input-controls': { id: 'fork-input-admission-controls', pass: 2, fail: 0, authorPass: 15,
    selectedTests: ['tests/web/fork-session-projection.spec.ts'] },
  'sdk-hook-reentry-red': { id: 'sdk-hook-close-reentry-red', pass: 0, fail: 2 },
  'sdk-hook-reentry-fixed': { id: 'sdk-hook-close-reentry-fixed', pass: 2, fail: 0 },
  'sdk-hook-reentry-controls': { id: 'sdk-hook-close-reentry-controls', pass: 6, fail: 0 },
  'sdk-hook-start-red': { id: 'sdk-hook-start-admission-red', pass: 0, fail: 2 },
  'sdk-hook-start-fixed': { id: 'sdk-hook-start-admission-fixed', pass: 2, fail: 0 },
  'telemetry-cleanup-refusal': { id: 'telemetry-cleanup-refusal', pass: 2, fail: 0 },
  'question-decision-race': { id: 'gateway-question-decision-race-fixture2', pass: 2, fail: 0,
    shortRoot: 'question-decision-independent' },
  'native-cold-query': { id: 'gateway-native-cold-query-fixture5', pass: 1, fail: 0,
    shortRoot: 'native-cold-query-independent', nativeColdQuery: true },
  watermark: { id: 'gateway-native-source-watermark', pass: 2, fail: 0 },
  'projection-fork': { id: 'native-projection-fork-fixture2', pass: 2, fail: 0 },
};
const name = process.argv[2], config = configs[name]; assert.ok(config);
assert.ok(free() >= 10 * 1024 ** 3);
const authorDir = join(authorBase, config.id + '-20261025'), author = join(authorDir, 'PilotDeck');
const authorManifest = join(author, 'candidate-manifest.json'), files = json(authorManifest).files;
if (config.frozenProtocol) {
  const folder = 'packages/sdk/generated/tool-protocol';
  const generated = readdirSync(join(author, folder)).sort().map(file => join(folder, file));
  assert.equal(generated.length, 10);
  assert.ok(generated.every(file => /\.(js|map|json|ts)$/.test(file)));
  files.push(...generated);
}
const originalReceipt = join(authorDir, 'receipt.json'), original = json(originalReceipt);
assert.equal(original.passed, config.authorPass ?? config.pass); assert.equal(original.failed, config.fail);
const provenance = [...files.map(file => join(author, file)), authorManifest, originalReceipt, original.log];
let coldQueryInput;
if (config.nativeColdQuery) {
  const priorRuntime = join(base, 'W5/question-decision-independent/runtime');
  const names = readdirSync(priorRuntime).filter(name => name.startsWith('question-answer-'));
  assert.equal(names.length, 1);
  const priorRoot = join(priorRuntime, names[0]), evidenceFile = join(priorRoot, 'evidence.json');
  const evidence = json(evidenceFile);
  assert.equal(evidence.winner, 'answer');
  coldQueryInput = { root: priorRoot, historyPath: evidence.originalHistoryPath };
  provenance.push(evidenceFile, coldQueryInput.historyPath, join(priorRoot, 'pilotdeck.yaml'));
}
let nativeHistory;
if (config.nativeMirror) {
  const external = json(authorManifest).external_inputs;
  assert.equal(external.length, 1);
  const input = external[0], source = readFileSync(input.source), frozen = readFileSync(input.frozen);
  assert.ok(source.equals(frozen));
  const entries = read(input.frozen).trim().split('\n').map(JSON.parse);
  assert.equal(entries.length, 47);
  assert.equal(entries.filter(entry => entry.type === 'tool_result').length, 1);
  assert.equal(entries.filter(entry => entry.type === 'turn_result').length, 2);
  provenance.push(input.source, input.frozen, input.provenance);
  nativeHistory = { ...input, bytes: frozen };
}
const preserved = provenance.map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
const dir = config.shortRoot ? join(base, 'W5', config.shortRoot) : join(root, name);
const candidate = join(dir, 'candidate'); assert.equal(existsSync(dir), false);
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  assert.ok(!file.startsWith('ui/') && !file.startsWith('apps/'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file));
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
if (nativeHistory) {
  const frozen = join(dir, 'native-source.jsonl'); copyFileSync(nativeHistory.frozen, frozen);
  nativeHistory = { ...nativeHistory, independent_frozen: frozen };
}
const manifest = join(dir, 'candidate.json');
writeFileSync(manifest, JSON.stringify({ author, files, candidate,
  scope: 'Exact dispatched frozen candidate;borrowed read-only dependencies;no build/install' }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' };
delete env.NODE_OPTIONS; delete env.W6_SESSION_COLD_RESUME; delete env.W6_SESSION_FORMAT_UPGRADE; delete env.W6_SESSION_MIGRATION_FAILURE;
delete env.W6_NATIVE_HISTORY;
delete env.W6_COLD_QUERY_INPUT;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out', W6_ARTIFACT_ROOT: 'runtime',
  XDG_CONFIG_HOME: 'xdg-config', XDG_CACHE_HOME: 'xdg-cache', XDG_DATA_HOME: 'xdg-data' })) {
  env[key] = join(dir, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR;
if (config.sdkArtifacts) {
  env.PILOTDECK_E_SDK_FOLLOWUP_ARTIFACT_DIR = env.W6_ARTIFACT_ROOT;
  env.PILOTDECK_E_SDK_CHAIN_ARTIFACT_DIR = env.W6_ARTIFACT_ROOT;
}
if (nativeHistory) env.W6_NATIVE_HISTORY = nativeHistory.independent_frozen;
if (coldQueryInput) {
  env.W6_COLD_QUERY_INPUT = join(dir, 'native-input.json');
  writeFileSync(env.W6_COLD_QUERY_INPUT, JSON.stringify(coldQueryInput, null, 2));
}
if (config.cold) env.W6_SESSION_COLD_RESUME = '1';
if (config.format) env.W6_SESSION_FORMAT_UPGRADE = '1';
if (config.migrationFailure) env.W6_SESSION_MIGRATION_FAILURE = '1';
if (config.project) {
  env.W6_MCP_PROJECT_BINDING = '1';
  env.W6_MCP_ACTIVE_TOOL_RELOAD = config.project === 'active' ? '1' : '0';
}
const args = original.command.slice(1), started_at = new Date().toISOString();
if (config.selectedTests) {
  for (let index = args.length - 1; index >= 0; index--) {
    if (/^tests\//.test(args[index]) && !config.selectedTests.includes(args[index])) args.splice(index, 1);
  }
  assert.deepEqual(args.filter(arg => /^tests\//.test(arg)), config.selectedTests);
}
if (config.pattern) args.splice(args.length - 1, 0, '--test-name-pattern=' + config.pattern);
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 60000, maxBuffer: 6 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(dir, 'test.log'); writeFileSync(artifact, log);
const counts = {};
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const drift = files.filter(file => !readFileSync(join(candidate, file)).equals(readFileSync(join(author, file))));
const current_drift = files.filter(file => !existsSync(join(workspace, file)) || !readFileSync(join(candidate, file)).equals(readFileSync(join(workspace, file))));
const author_changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || item.mtime_ms !== statSync(item.file).mtimeMs).map(item => item.file);
const diagnostics = log.split('\n').filter(line => /^# W6_(SELECTED|EXTENSION_STAGE_RETENTION|SESSION_SELECTED|EXTENSION_PROJECT|SDK_MCP_CONFIGURATION_(SERIAL|SNAPSHOT)|SDK_RESOURCE_MCP_(ADMISSION|LIFECYCLE|STOP_SUFFIX)|SDK_STORE|SDK_BATCH|SDK_NATIVE_MIRROR)/.test(line));
const receipt = { run_id: 'W5-W6-SELECTED-CLOSURE-' + name.toUpperCase() + '-INDEPENDENT-20261025', name,
  started_at, finished_at: new Date().toISOString(), cwd: candidate, candidate: manifest, author,
  command: [process.execPath, ...args], exit_code: result.status, signal: result.signal, error: result.error?.message, artifact, counts,
  passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)), failing: log.split('\n').filter(line => /^not ok \d+ - /.test(line)),
  source_files: files.length, drift, current_drift, diagnostics, author_changed,
  cold_query_input: coldQueryInput,
  external_input: nativeHistory ? { source: nativeHistory.source, author_frozen: nativeHistory.frozen,
    independent_frozen: nativeHistory.independent_frozen, provenance: nativeHistory.provenance, entries: 47,
    bytes_equal_after: nativeHistory.bytes.equals(readFileSync(nativeHistory.source))
      && nativeHistory.bytes.equals(readFileSync(nativeHistory.frozen))
      && nativeHistory.bytes.equals(readFileSync(nativeHistory.independent_frozen)) } : undefined,
  preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })),
  evidence_classification: config.fail ? 'INDEPENDENTLY_REPRODUCED_FROZEN_PRODUCT_RED' : 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_EVIDENCE',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', free_bytes_after: free(), single_serial_runner: true };
writeFileSync(join(dir, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ name, counts, current_drift, drift, author_changed, artifact }));
assert.equal(result.status, config.fail ? 1 : 0); assert.equal(result.signal, null);
const skipped = config.pattern ? counts.skipped : 0;
assert.ok(skipped === 0 || (config.pattern && skipped === config.authorPass - config.pass));
assert.deepEqual(counts, { tests: config.pass + config.fail + skipped, pass: config.pass, fail: config.fail, cancelled: 0, skipped });
assert.deepEqual(drift, []); assert.deepEqual(author_changed, []); assert.ok(free() >= 10 * 1024 ** 3);
