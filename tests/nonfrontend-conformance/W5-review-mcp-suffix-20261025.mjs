import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const gatewayReceiptRetry = process.argv[2] === 'gateway-receipt-retry';
assert.ok(process.argv[2] === undefined || gatewayReceiptRetry);
const root = join(artifacts, 'W5/' + (gatewayReceiptRetry ? 'private-mcp-suffix-20261025-gateway-b' : 'private-mcp-suffix-20261025'));
assert.equal(existsSync(root), false);
const free = () => { const s = statfsSync(source); return s.bavail * s.bsize; };
assert.ok(free() >= 10 * 1024 ** 3);
mkdirSync(root);
const groups = [
  { id: 'router', author: 'mcp-native-router-reload-20261025', test: 'W6-mcp-native-router-reload.spec.mjs', count: 2 },
  { id: 'gateway', author: 'mcp-native-gateway-turn-closure2-20261025', test: 'W6-mcp-native-gateway-turn.spec.mjs', count: 1 },
];
const receipts = [];
for (const group of groups.filter(group => !gatewayReceiptRetry || group.id === 'gateway')) {
  const author = join(artifacts, 'W6/remediation', group.author, 'PilotDeck');
  const manifest = JSON.parse(readFileSync(join(author, 'candidate-manifest.json'), 'utf8'));
  assert.equal(new Set(manifest.files).size, manifest.files.length);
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
    boundary: 'Exact author frozen closure plus available frozen metadata; shared node_modules borrowed, no W6 writes', whole_clause_pass: false }, null, 2));
  const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1',
    W6_ARTIFACT_ROOT: join(destination, 'runtime'), W5_ARTIFACT_ROOT: join(destination, 'runtime'),
    TMPDIR: join(destination, 'tmp'), PILOT_HOME: join(destination, 'home'), PILOT_OUTPUT_DIR: join(destination, 'out'),
    XDG_CONFIG_HOME: join(destination, 'config'), XDG_CACHE_HOME: join(destination, 'cache'), XDG_DATA_HOME: join(destination, 'data') };
  delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
  for (const key of ['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR', 'XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_DATA_HOME']) mkdirSync(env[key]);
  const available = free(); assert.ok(available >= 10 * 1024 ** 3);
  const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', 'tests/nonfrontend-conformance/' + group.test];
  const started = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 ** 2 });
  const log = (result.stdout ?? '') + (result.stderr ?? '');
  writeFileSync(join(destination, 'test.log'), log);
  writeFileSync(join(destination, 'execution.json'), JSON.stringify({ exit_code: result.status, signal: result.signal,
    started_at: started, finished_at: new Date().toISOString(), command: [process.execPath, ...args],
    cwd: candidate, free_bytes_before: available }, null, 2));
  const counts = {};
  for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
  const evidence = (group.id === 'router' ? ['native-router-success', 'native-router-refusal'] : ['native-gateway-turn'])
    .map(name => JSON.parse(readFileSync(join(env.W6_ARTIFACT_ROOT, name, 'evidence.json'), 'utf8')));
  const drift = files.filter(file => !readFileSync(join(author, file)).equals(readFileSync(join(candidate, file))));
  const authorChanged = before.filter(({ file, size, mtime }) => {
    const stat = statSync(join(author, file)); return stat.size !== size || stat.mtimeMs !== mtime
      || !readFileSync(join(author, file)).equals(readFileSync(join(candidate, file)));
  });
  const receipt = { run_id: 'W5-W6-MCP-NATIVE-' + group.id.toUpperCase() + '-20261025' + (gatewayReceiptRetry ? '-B' : ''),
    author_candidate: author, candidate: candidatePath, cwd: candidate, files: files.length,
    started_at: started, finished_at: new Date().toISOString(), command: [process.execPath, ...args], env_overrides: Object.fromEntries(
      ['W6_ARTIFACT_ROOT', 'W5_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR', 'XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_DATA_HOME', 'TSX_DISABLE_CACHE'].map(key => [key, env[key]])),
    exit_code: result.status, signal: result.signal, counts, evidence, artifact: join(destination, 'test.log'),
    drift, author_changed: authorChanged, free_bytes_before: available, free_bytes_after: free(),
    single_serial_runner: true, classification: 'INDEPENDENT_FROZEN_NEW_SUFFIX_ONLY', whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
  writeFileSync(join(destination, 'receipt.json'), JSON.stringify(receipt, null, 2));
  receipts.push(receipt);
  console.log(JSON.stringify({ group: group.id, exit_code: result.status, signal: result.signal, counts, receipt: join(destination, 'receipt.json'), drift, authorChanged }));
  assert.equal(result.status, 0); assert.equal(result.signal, null);
  assert.deepEqual(counts, { tests: group.count, pass: group.count, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(drift, []); assert.deepEqual(authorChanged, []);
  assert.equal(evidence.length, group.count);
  for (const item of evidence) {
    const pids = item.pids;
    assert.ok(pids.length >= 2);
    for (const pid of pids) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
    assert.ok((item.final.pidsLive ?? item.final.live).every(live => live === false));
  }
}
writeFileSync(join(root, 'serial-receipt.json'), JSON.stringify({ receipts, whole_clause_pass: false }, null, 2));
