import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = join(artifacts, 'W5/private-ownership-20261025-b');
assert.equal(existsSync(root), false);
const free = () => { const s = statfsSync(source); return s.bavail * s.bsize; };
assert.ok(free() >= 10 * 1024 ** 3);
mkdirSync(root);
const readJson = file => JSON.parse(readFileSync(file, 'utf8'));
const authorRoot = name => join(artifacts, 'W6/remediation', name, 'PilotDeck');
const current = authorRoot('channel-telemetry-ownership-20261025');
const oldTelemetry = readJson(join(artifacts, 'W5/private-review-4900/w5-telemetry-boundary-1132.json'));
const oldChannel = readJson(join(artifacts, 'W5/private-review-4940/w5-channel-registration-1146.json'));
const compare = (receipt, selected) => {
  assert.equal(receipt.exit, 0);
  const files = readJson(receipt.manifestPath).files;
  const changed = files.filter(file => !existsSync(join(current, file)) || !readFileSync(join(receipt.candidate, file)).equals(readFileSync(join(current, file))));
  for (const file of selected) assert.ok(readFileSync(join(receipt.candidate, file)).equals(readFileSync(join(current, file))), file);
  return { receipt, captured_files: files.length, changed, selected_equal: selected };
};
const observerFiles = ['src/telemetry/TelemetryObserverRegistry.ts', 'src/telemetry/index.ts', 'src/composition/moduleAssembly.ts',
  'tests/nonfrontend-conformance/W6-remediation-telemetry-boundary.spec.ts', 'tests/telemetry/telemetry-observer-registry.spec.ts'];
const channelFiles = ['src/cli/pilotdeckServer.ts', 'src/adapters/channel/protocol/registration.ts', 'src/composition/moduleAssembly.ts',
  'src/gateway/server/GatewayServer.ts', 'tests/nonfrontend-conformance/W6-remediation-channel-registration.spec.ts'];
const telemetry = compare(oldTelemetry, observerFiles), channel = compare(oldChannel, channelFiles);
assert.equal(telemetry.changed.length, 7); assert.equal(channel.changed.length, 7);
const validate = text => text.slice(text.indexOf('  const target = input.port'), text.length).trim();
const oldValidate = validate(readFileSync(join(oldTelemetry.candidate, 'src/composition/portAssembly.ts'), 'utf8'));
const newValidate = validate(readFileSync(join(current, 'src/composition/portAssembly.ts'), 'utf8'))
  .replace('input.moduleId ?? input.contract', 'input.contract')
  .replace('input.instanceId ?? `${input.contract}:${randomUUID()}`', '`${input.contract}:${randomUUID()}`')
  .replace('input.instancePolicy ?? "parallel"', '"parallel"');
assert.equal(newValidate, oldValidate);
const registry = readFileSync(join(current, observerFiles[0]), 'utf8');
assert.doesNotMatch(registry, /moduleId:|instanceId:|instancePolicy:/);
const sdkManifestPath = join(artifacts, 'W5/private-sdk-borrowed-20261024/candidate.json');
const sdk = readJson(sdkManifestPath);
for (const file of sdk.files) assert.ok(readFileSync(join(sdk.candidate, file)).equals(readFileSync(join(sdk.authorCandidate, file))), file);
const sdkReceipt = readJson(join(artifacts, 'W5/private-sdk-borrowed-20261024/receipt.json'));
writeFileSync(join(root, 'reuse-comparison.json'), JSON.stringify({ telemetry, channel, sdk: { manifest: sdkManifestPath, receipt: sdkReceipt,
  files_equal: sdk.files.length }, validate_without_optional_identity_fields_equal: true, whole_clause_pass: false }, null, 2));

const groups = [
  { id: 'selected', author: 'selected-ownership-behavior-20261025', fixture: 'tests/nonfrontend-conformance/W6-selected-ownership-behavior.spec.mjs', count: 14 },
  { id: 'telemetry-timeout', author: 'channel-telemetry-ownership-20261025', fixture: 'tests/nonfrontend-conformance/W6-remediation-telemetry-boundary.spec.ts',
    pattern: '^W6 telemetry actual HTTP timeout retains original event behind detached counters and config$', count: 1 },
];
const receipts = [];
for (const group of groups) {
  const author = authorRoot(group.author), manifest = readJson(join(author, 'candidate-manifest.json'));
  const metadata = ['package.json', 'tsconfig.json', 'pnpm-lock.yaml', 'packages/sdk/package.json'];
  const files = [...new Set([...manifest.files, ...metadata.filter(file => existsSync(join(author, file)))])].sort();
  const before = files.map(file => ({ file, size: statSync(join(author, file)).size, mtime: statSync(join(author, file)).mtimeMs }));
  const destination = join(root, group.id), candidate = join(destination, 'candidate');
  mkdirSync(candidate, { recursive: true });
  for (const file of files) {
    assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
    mkdirSync(dirname(join(candidate, file)), { recursive: true });
    copyFileSync(join(author, file), join(candidate, file));
  }
  symlinkSync(join(source, 'node_modules'), join(candidate, 'node_modules'));
  const candidatePath = join(destination, 'candidate.json');
  writeFileSync(candidatePath, JSON.stringify({ source: author, candidate, files, author_manifest: join(author, 'candidate-manifest.json'),
    dependencies: 'Shared workspace node_modules borrowed; not independently frozen', whole_clause_pass: false }, null, 2));
  const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1',
    W6_ARTIFACT_ROOT: join(destination, 'runtime'), W5_ARTIFACT_ROOT: join(destination, 'runtime'), TMPDIR: join(destination, 'tmp'),
    PILOT_HOME: join(destination, 'home'), PILOT_OUTPUT_DIR: join(destination, 'out'), XDG_CONFIG_HOME: join(destination, 'config'),
    XDG_CACHE_HOME: join(destination, 'cache'), XDG_DATA_HOME: join(destination, 'data') };
  delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
  for (const key of ['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR', 'XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_DATA_HOME']) mkdirSync(env[key]);
  const available = free(); assert.ok(available >= 10 * 1024 ** 3);
  const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000',
    ...(group.pattern ? ['--test-name-pattern=' + group.pattern] : []), group.fixture];
  const started = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 ** 2 });
  const log = (result.stdout ?? '') + (result.stderr ?? '');
  writeFileSync(join(destination, 'test.log'), log);
  const execution = { exit_code: result.status, signal: result.signal, started_at: started, finished_at: new Date().toISOString(),
    command: [process.execPath, ...args], cwd: candidate, free_bytes_before: available };
  writeFileSync(join(destination, 'execution.json'), JSON.stringify(execution, null, 2));
  const counts = {};
  for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
  const drift = files.filter(file => !readFileSync(join(author, file)).equals(readFileSync(join(candidate, file))));
  const authorChanged = before.filter(({ file, size, mtime }) => { const s = statSync(join(author, file)); return s.size !== size || s.mtimeMs !== mtime; });
  const receipt = { ...execution, run_id: 'W5-W6-OWNERSHIP-' + group.id.toUpperCase() + '-20261025', author_candidate: author,
    candidate: candidatePath, source_files: files.length, counts, artifact: join(destination, 'test.log'),
    env_overrides: Object.fromEntries(['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR', 'XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_DATA_HOME', 'TSX_DISABLE_CACHE'].map(key => [key, env[key]])),
    drift, author_changed: authorChanged, free_bytes_after: free(), single_serial_runner: true,
    classification: 'INDEPENDENT_FROZEN_SELECTED_BEHAVIOR', whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
  writeFileSync(join(destination, 'receipt.json'), JSON.stringify(receipt, null, 2));
  receipts.push(receipt);
  console.log(JSON.stringify({ group: group.id, counts, exit_code: result.status, signal: result.signal, drift, authorChanged }));
  assert.equal(result.status, 0); assert.equal(result.signal, null);
  assert.equal(counts.pass, group.count); assert.equal(counts.fail, 0); assert.equal(counts.cancelled, 0);
  assert.equal(counts.tests, counts.pass + counts.skipped);
  assert.deepEqual(drift, []); assert.deepEqual(authorChanged, []);
}
writeFileSync(join(root, 'serial-receipt.json'), JSON.stringify({ receipts, whole_clause_pass: false }, null, 2));
