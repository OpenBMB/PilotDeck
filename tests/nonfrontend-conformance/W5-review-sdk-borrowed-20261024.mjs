import assert from 'node:assert/strict';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statfsSync, statSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const authorFile = join(workspace, 'docs/plan/nonfrontend-conformance/W6/remediation/sdk-borrowed-current-20261024.json');
const author = JSON.parse(readFileSync(authorFile)), manifest = JSON.parse(readFileSync(author.manifest));
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-sdk-borrowed-20261024';
assert.equal(existsSync(root), false);
const disk = statfsSync(workspace); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(author.exit, 0); assert.equal(author.passed, 1); assert.equal(manifest.files.length, 27);
const test = 'tests/nonfrontend-conformance/W6-sdk-borrowed-mcp.spec.mjs';
const snapshots = [authorFile, author.manifest, author.log, author.generationLog, author.buildLog,
  ...manifest.files.map(file => join(author.candidate, file))];
const metadata = path => { const info = statSync(path); return { path, size: info.size, mtimeMs: info.mtimeMs }; };
const before = snapshots.map(metadata), candidate = join(root, 'candidate');
mkdirSync(candidate, { recursive: true });
for (const file of manifest.files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  assert.ok(readFileSync(join(author.candidate, file)).equals(readFileSync(join(workspace, file))), file);
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  copyFileSync(join(author.candidate, file), join(candidate, file));
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
  TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ ...manifest, candidate, authorCandidate: author.candidate,
  dependencies: 'Workspace node_modules borrowed read-only; bytes not independently frozen', whole_clause_pass: false }, null, 2));
const stages = [];
function runStage(name, args, cwd = candidate) {
  const start = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
  const output = (result.stdout ?? '') + (result.stderr ?? '');
  const log = join(root, name + '.log'); writeFileSync(log, output);
  stages.push({ name, command: [process.execPath, ...args], cwd, start, end: new Date().toISOString(), exit: result.status, signal: result.signal, log });
  writeFileSync(join(root, 'stages.json'), JSON.stringify(stages, null, 2));
  assert.equal(result.status, 0, output); assert.equal(result.signal, null);
  return output;
}
runStage('generate', ['packages/sdk/scripts/generate-tool-protocol.mjs']);
runStage('build', [join(workspace, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.json'], join(candidate, 'packages/sdk'));
const output = runStage('test', ['--test', '--test-concurrency=1', '--test-timeout=10000', test]);
const counts = {};
for (const line of output.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
assert.deepEqual(counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
const drift = manifest.files.filter(file => !readFileSync(join(candidate, file)).equals(readFileSync(join(author.candidate, file))));
assert.deepEqual(drift, []); assert.deepEqual(snapshots.map(metadata), before);
const receipt = { run_id: 'W5-W6-SDK-BORROWED-CURRENT-20261024', started_at: stages[0].start,
  finished_at: stages.at(-1).end, exit_code: 0, counts, artifact: stages.at(-1).log,
  candidate: join(root, 'candidate.json'), cwd: candidate, source_files: 27, drift, stages,
  retained_author_paths_unchanged: before.length, current_inputs_equal: true,
  classification: 'INDEPENDENT_BOUNDED_ORIGINAL_ASSERTION', whole_clause_pass: false,
  windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify(receipt));
