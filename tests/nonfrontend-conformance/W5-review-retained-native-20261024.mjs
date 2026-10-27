import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from './W5-archive-child-process-20261026.mjs';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statfsSync, statSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-retained-native-20261024-b';
assert.equal(existsSync(root), false);
const read = path => readFileSync(path, 'utf8');
const authorBase = join(workspace, 'docs/plan/nonfrontend-conformance/W6/remediation');
const disposition = JSON.parse(read(join(authorBase, 'retained-evidence-disposition-20261024.json')));
const author = JSON.parse(read(join(authorBase, 'startup-native-lock-20261024-typed.json')));
const manifest = JSON.parse(read(author.manifest));
const copiedFiles = [...new Set([...manifest.files, 'package.json', 'pnpm-lock.yaml', 'tsconfig.json'])];
const stats = path => { const s = statSync(path); return { path, size: s.size, mtimeMs: s.mtimeMs }; };
const retainedPaths = [...new Set([author.manifest, author.log,
  join(authorBase, 'startup-native-lock-20261024-typed.json'),
  join(authorBase, 'retained-evidence-disposition-20261024.json'),
  ...copiedFiles.map(file => join(author.candidateRoot, file))])];
const before = retainedPaths.map(stats);
const comparisons = disposition.current_delta_source_reviews.map(delta => {
  let actual;
  try { actual = execFileSync('git', ['diff', '--no-index', '--', delta.frozen, delta.current], { encoding: 'utf8' }); }
  catch (error) { if (error.status !== 1) throw error; actual = error.stdout; }
  assert.equal(actual, delta.patch);
  assert.ok(readFileSync(delta.current).equals(readFileSync(delta.current_frozen)));
  return { file: delta.file, old_frozen: delta.frozen, new_frozen: delta.current_frozen,
    patch_exact: true, current_equals_new_frozen: true };
});
assert.equal(comparisons.length, 12);
assert.equal(new Set(comparisons.map(item => item.file)).size, 7);
const cliFile = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation/reviews/w6-cli-code-959-independent-20261024.json');
const cli = JSON.parse(read(cliFile));
assert.equal(cli.id, 'W5-W6-CLI-CODE-959-20261024');
assert.equal(cli.anchors.length, 9);
assert.ok(readFileSync(join(workspace, cli.source)).equals(readFileSync('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/automation-fallback-713/' + cli.source)));
const disk = statfsSync(workspace);
assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const candidate = join(root, 'candidate');
mkdirSync(candidate, { recursive: true });
for (const file of copiedFiles) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  copyFileSync(join(author.candidateRoot, file), join(candidate, file));
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_DISABLED: '1',
  W6_ARTIFACT_ROOT: join(root, 'storage'), TMPDIR: join(root, 'tmp'),
  PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS;
env.TMP = env.TEMP = env.TMPDIR;
for (const name of ['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[name]);
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000',
  'tests/nonfrontend-conformance/W6-startup-native-lock-drain.spec.ts'];
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ ...manifest, candidateRoot: candidate,
  files: copiedFiles, authorCandidate: author.candidateRoot, dependencies: 'Workspace node_modules borrowed read-only; bytes not frozen' }, null, 2) + '\n');
const started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 8 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? '');
writeFileSync(join(root, 'test.log'), log);
const counts = {}, trace = [];
for (const line of log.split('\n')) {
  const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line);
  if (match) counts[match[1]] = Number(match[2]);
  const event = /^# W6_NATIVE_LOCK_DRAIN (.*)$/.exec(line);
  if (event) trace.push(JSON.parse(event[1]));
}
const receipt = { run_id: 'W5-W6-NATIVE-LOCK-SUFFIX-20261024', started_at: started, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, counts, trace,
  artifact: join(root, 'test.log'), candidate: join(root, 'candidate.json'), source_files: manifest.files.length,
  drift: copiedFiles.filter(file => !readFileSync(join(candidate, file)).equals(readFileSync(join(author.candidateRoot, file)))),
  classification: 'INDEPENDENT_BOUNDED_NATIVE_SUFFIX', whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED',
  env_overrides: Object.fromEntries(['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR', 'TSX_DISABLE_CACHE'].map(key => [key, env[key]])) };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
assert.equal(result.status, 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(receipt.drift, []);
const index = event => trace.find(item => item.event === event)?.order;
assert.equal(trace.filter(item => item.event === 'fs.unlink.lock').length, 2);
assert.ok(index('fs.open.lock.1.native-acquired') < index('fs.open.lock.2.native-acquired'));
assert.ok(index('registry.recovery.settled') < index('gateway.dispose.resolve'));
assert.ok(index('gateway.dispose.resolve') < index('fs.rm.root.enter'));
assert.equal(trace.find(item => item.event === 'fs.rm.root.enter').pendingRecovery, false);
assert.deepEqual(retainedPaths.map(stats), before);
writeFileSync(join(root, 'review.json'), JSON.stringify({ comparisons, cli_mapping: { report: cliFile, id: cli.id, anchors: 9,
  rerun: false, author_pending_mapping_stale: true }, retained_stats_before_after_equal: before.length,
  receipt: join(root, 'receipt.json'), original_ENOTEMPTY_reproduced: false, old_1645_native_repair686_rerun: false,
  w6_writes: 0, parent_acceptance: 0, whole_clause_pass: false }, null, 2) + '\n');
console.log(JSON.stringify({ root, counts, trace, exact_delta_pairs: comparisons.length, unique_delta_files: 7,
  retained_stats_unchanged: before.length, sources: manifest.files.length }));
