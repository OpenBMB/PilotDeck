import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const authorBase = join(artifacts, 'W6/remediation/sdk-original-timeout-successor-20261025');
const author = join(authorBase, 'PilotDeck');
const root = join(artifacts, 'W5/private-sdk-original-timeout-successor-20261025');
const candidate = join(root, 'candidate');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const manifest = join(author, 'candidate-manifest.json'), files = json(manifest).files;
const authorReceipt = json(join(authorBase, 'receipt.json'));
assert.equal(authorReceipt.passed, 3); assert.equal(authorReceipt.failed, 0);
const free = () => { const s = statfsSync(workspace); return s.bavail * s.bsize; };
assert.ok(free() >= 10 * 1024 ** 3); assert.equal(existsSync(root), false);
const preserveFiles = [...files.map(file => join(author, file)), manifest, join(authorBase, 'receipt.json'),
  ...['sdk-original-timeout-successor-20261025.log', 'generate.log', 'build.log'].map(file => join(authorBase, file))];
const preserved = preserveFiles.map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file));
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
const candidatePath = join(root, 'candidate.json');
writeFileSync(candidatePath, JSON.stringify({ author, candidate, files, whole_clause_pass: false }, null, 2));
const env = { ...process.env, PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' }; delete env.NODE_OPTIONS;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out',
  XDG_CONFIG_HOME: 'config', XDG_CACHE_HOME: 'cache', XDG_DATA_HOME: 'data', W6_ARTIFACT_ROOT: 'runtime' })) {
  env[key] = join(root, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR;
const executions = [];
function execute(name, args) {
  assert.ok(free() >= 10 * 1024 ** 3);
  const started_at = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
  const log = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(root, name + '.log');
  writeFileSync(artifact, log);
  const execution = { name, command: [process.execPath, ...args], cwd: candidate, started_at,
    finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal, artifact };
  executions.push(execution);
  writeFileSync(join(root, 'executions.json'), JSON.stringify(executions, null, 2));
  assert.equal(result.status, 0, log); assert.equal(result.signal, null); return { execution, log };
}
execute('generate', ['packages/sdk/scripts/generate-tool-protocol.mjs']);
execute('build', ['node_modules/typescript/bin/tsc', '-p', 'packages/sdk/tsconfig.json']);
const { execution, log } = execute('test', ['--test', '--test-concurrency=1', '--test-timeout=10000',
  'tests/nonfrontend-conformance/W6-sdk-borrowed-mcp.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-sdk-owned-mcp.spec.mjs']);
const counts = {};
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const drift = files.filter(file => !readFileSync(join(candidate, file)).equals(readFileSync(join(author, file))));
const currentDrift = files.filter(file => !existsSync(join(workspace, file)) || !readFileSync(join(workspace, file)).equals(readFileSync(join(candidate, file))));
const changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || item.mtime_ms !== statSync(item.file).mtimeMs).map(item => item.file);
const receipt = { ...execution, run_id: 'W5-W6-SDK-ORIGINAL-TIMEOUT-SUCCESSOR-INDEPENDENT-20261025', candidate: candidatePath,
  counts, passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)), preparations: executions.slice(0, 2),
  source_files: files.length, drift, current_drift: currentDrift, author_changed: changed,
  preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })),
  boundary: 'Three unchanged original SDK timeout assertions against independently generated/built frozen current selected package inputs. Real100ms timer and private native MCP listeners,controlled transport. Borrowed listener stays406/close0,owned and late-start listener close1/refuse HTTP,submit0. Native listeners only,not installed public SDK/remote Gateway/arbitrary concurrent endpoint acquisition,hostile cleanup or full lifecycle acceptance. Dependencies borrowed and unfrozen;independent selected build is not complete schema/source authority or reproducibility proof.',
  single_serial_runner: true, free_bytes_after: free(), whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ counts, preparations: executions.slice(0, 2).map(item => ({ name: item.name, exit_code: item.exit_code })),
  source_files: files.length, drift, current_drift: currentDrift, author_changed: changed, free_bytes: free() }));
assert.deepEqual(counts, { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(drift, []); assert.deepEqual(changed, []);
