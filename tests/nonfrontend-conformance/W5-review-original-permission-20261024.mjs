import assert from 'node:assert/strict';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statfsSync, statSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const authorFile = join(workspace, 'docs/plan/nonfrontend-conformance/W6/remediation/startup-original-permission-20261024.json');
const author = JSON.parse(readFileSync(authorFile)), manifest = JSON.parse(readFileSync(author.manifest));
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-original-permission-20261024';
assert.equal(existsSync(root), false);
const disk = statfsSync(workspace); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(manifest.files.length, 889);
const files = [...new Set([...manifest.files, 'package.json', 'tsconfig.json', 'packages/sdk/package.json'])];
const snapshots = [authorFile, author.manifest, author.log, ...files.map(file => join(author.candidate, file))];
const metadata = path => { const s = statSync(path); return { path, size: s.size, mtimeMs: s.mtimeMs }; };
const before = snapshots.map(metadata), candidate = join(root, 'candidate');
mkdirSync(candidate, { recursive: true });
const currentDrift = [];
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  if (!readFileSync(join(author.candidate, file)).equals(readFileSync(join(workspace, file)))) currentDrift.push(file);
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  copyFileSync(join(author.candidate, file), join(candidate, file));
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_DISABLED: '1',
  TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out'),
  PILOTDECK_E_SDK_FOLLOWUP_ARTIFACT_DIR: join(root, 'behavior') };
delete env.NODE_OPTIONS; delete env.E_INSTALLED_SDK_ENTRY;
env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR', 'PILOTDECK_E_SDK_FOLLOWUP_ARTIFACT_DIR']) mkdirSync(env[key]);
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ ...manifest, candidate, files, authorCandidate: author.candidate,
  current_drift: currentDrift, dependencies: 'Workspace node_modules borrowed read-only; bytes not independently frozen', whole_clause_pass: false }, null, 2));
const stages = [];
function runStage(name, args) {
  const start = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 70000, maxBuffer: 12 * 1024 ** 2 });
  const output = (result.stdout ?? '') + (result.stderr ?? ''), log = join(root, name + '.log');
  writeFileSync(log, output);
  stages.push({ name, command: [process.execPath, ...args], cwd: candidate, start, end: new Date().toISOString(), exit: result.status, signal: result.signal, log });
  writeFileSync(join(root, 'stages.json'), JSON.stringify(stages, null, 2));
  return { output, result };
}
const generation = runStage('generate', ['packages/sdk/scripts/generate-tool-protocol.mjs']);
assert.equal(generation.result.status, 0, generation.output);
const { output, result } = runStage('test', ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=60000',
  'tests/nonfrontend-conformance/W4-permission-cleanup-diagnostic.spec.ts']);
const counts = {}, trace = [];
let fragment = '', joined = 0, pending;
for (const line of output.split('\n')) {
  const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line);
  if (match) counts[match[1]] = Number(match[2]);
  if (line.startsWith('# W4_NATIVE_CLEANUP_PENDING ')) pending = JSON.parse(line.slice('# W4_NATIVE_CLEANUP_PENDING '.length));
  if (line.startsWith('# W4_NATIVE_CLEANUP_TRACE ')) fragment = line.slice('# W4_NATIVE_CLEANUP_TRACE '.length);
  else if (fragment && line.startsWith('# ')) { fragment += line.slice(2); joined++; }
  else continue;
  try { trace.push(JSON.parse(fragment)); fragment = ''; } catch {}
}
assert.equal(fragment, '', 'No incomplete diagnostic JSON fragment');
const receipt = { run_id: 'W5-W6-ORIGINAL-PERMISSION-20261024', started_at: stages[0].start, finished_at: stages.at(-1).end,
  exit_code: result.status, signal: result.signal, counts, stages, artifact: stages.at(-1).log,
  candidate: join(root, 'candidate.json'), cwd: candidate, source_files: files.length, author_manifest_files: 889,
  current_drift: currentDrift,
  drift: files.filter(file => !readFileSync(join(candidate, file)).equals(readFileSync(join(author.candidate, file)))),
  trace, pending, joined_reporter_fragments: joined, retained_author_paths_unchanged: before.length,
  classification: 'INDEPENDENT_BOUNDED_ORIGINAL_SCENARIO', whole_clause_pass: false,
  original_ENOTEMPTY_reproduced: output.includes('"code":"ENOTEMPTY"'), windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
assert.equal(result.status, 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(receipt.drift, []); assert.deepEqual(snapshots.map(metadata), before);
assert.deepEqual(pending, { pendingAtFixtureEnd: [], pendingAfterDrain: [] });
for (let index = 0; index < trace.length; index++) assert.equal(trace[index].order, index + 1);
const remove = trace.findLast(event => event.operation.startsWith('fs.rm:') && event.event === 'enter');
const recovery = trace.findLast(event => event.operation.startsWith('registry.markOrphansInterrupted:') && event.event === 'resolve');
assert.ok(remove && recovery && recovery.order < remove.order);
assert.deepEqual(remove.pending, []);
assert.equal(trace.findLast(event => event.operation === remove.operation)?.event, 'resolve');
assert.equal(existsSync(remove.path), false);
console.log(JSON.stringify({ root, counts, trace_events: trace.length, recovery_order: recovery.order,
  remove_order: remove.order, joined, current_drift: currentDrift, author_paths_unchanged: before.length }));
