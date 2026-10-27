import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const base = join(artifacts, 'W6/remediation');
const authorBase = join(base, 'api-content-shape-fixed-20261025'), author = join(authorBase, 'PilotDeck');
const redBase = join(base, 'api-content-shape-red-20261025'), red = join(redBase, 'PilotDeck');
const root = join(artifacts, 'W5/private-api-content-shape-20261025'), candidate = join(root, 'candidate');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const free = () => { const disk = statfsSync(workspace); return disk.bavail * disk.bsize; };
const files = json(join(author, 'candidate-manifest.json')).files;
const redFiles = json(join(red, 'candidate-manifest.json')).files;
assert.deepEqual(files, redFiles);
const delta = files.filter(file => !readFileSync(join(author, file)).equals(readFileSync(join(red, file))));
assert.deepEqual(delta, ['src/adapters/channel/api-server/ApiServerChannel.ts']);
const beforeFree = free(); assert.ok(beforeFree >= 10 * 1024 ** 3); assert.equal(existsSync(root), false);
const preservationPaths = [...files.map(file => join(author, file)), ...redFiles.map(file => join(red, file)),
  join(author, 'candidate-manifest.json'), join(red, 'candidate-manifest.json'),
  join(authorBase, 'receipt.json'), join(authorBase, 'api-content-shape-fixed-20261025.log'),
  join(redBase, 'receipt.json'), join(redBase, 'api-content-shape-red-20261025.log'),
  join(base, 'api-content-shape-controls-20261025/receipt.json'),
  join(base, 'api-content-shape-type-closure-20261025/types-receipt.json')];
const preserved = preservationPaths.map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
const redLog = read(join(redBase, 'api-content-shape-red-20261025.log'));
assert.match(redLog, /at String/); assert.match(redLog, /at Array\.join/);
assert.match(redLog, /# pass 1/); assert.match(redLog, /# fail 2/);
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file));
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
const candidatePath = join(root, 'candidate.json');
writeFileSync(candidatePath, JSON.stringify({ author, candidate, files, red, red_green_delta: delta,
  dependency_boundary: 'Shared workspace node_modules borrowed;not independently frozen', whole_clause_pass: false }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' };
delete env.NODE_OPTIONS;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out',
  XDG_CONFIG_HOME: 'config', XDG_CACHE_HOME: 'cache', XDG_DATA_HOME: 'data', W6_ARTIFACT_ROOT: 'runtime' })) {
  env[key] = join(root, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR; env.W5_ARTIFACT_ROOT = env.W6_ARTIFACT_ROOT;
assert.ok(free() >= 10 * 1024 ** 3);
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=20000',
  'tests/nonfrontend-conformance/W6-api-content-shape.spec.mjs'];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(root, 'test.log');
writeFileSync(artifact, log);
writeFileSync(join(root, 'execution.json'), JSON.stringify({ started_at, finished_at: new Date().toISOString(),
  exit_code: result.status, signal: result.signal, command: [process.execPath, ...args], cwd: candidate }, null, 2));
const counts = {};
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const children = log.split('\n').filter(line => line.startsWith('# W6_API_CONTENT_CHILD '))
  .map(line => JSON.parse(line.slice('# W6_API_CONTENT_CHILD '.length).replace(/\\\\/g, '\\')));
const drift = files.filter(file => !readFileSync(join(author, file)).equals(readFileSync(join(candidate, file))));
const currentDrift = files.filter(file => !existsSync(join(workspace, file)) || !readFileSync(join(workspace, file)).equals(readFileSync(join(candidate, file))));
const changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || statSync(item.file).mtimeMs !== item.mtime_ms).map(item => item.file);
const receipt = { run_id: 'W5-W6-API-CONTENT-SHAPE-INDEPENDENT-20261025', started_at, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, artifact, candidate: candidatePath,
  source_files: files.length, counts, children, passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)),
  drift, current_drift: currentDrift, author_changed: changed, original_fixture_equal: true, red_green_delta: delta,
  preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms, unchanged: !changed.includes(file) })),
  free_bytes_before: beforeFree, free_bytes_after: free(), single_serial_runner: true, tsx_cache_disabled: true,
  classification: 'INDEPENDENT_BOUNDED_API_CONTENT_TEXT_PART_REFUSAL', production_changes: [],
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ counts, exit_code: result.status, children: children.map(child => ({ scene: child.scene, exit: child.exit })),
  drift, current_drift: currentDrift, author_changed: changed }));
assert.equal(result.status, 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(children.length, 3); assert.ok(children.every(child => child.exit === 0 && child.signal === null));
assert.deepEqual(drift, []); assert.deepEqual(changed, []);
