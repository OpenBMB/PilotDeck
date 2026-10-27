import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const authorBase = join(base, 'W6/remediation');
const root = join(base, 'W5/private-retired-runtime-failure-independent-20261025');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const free = () => { const disk = statfsSync(workspace); return disk.bavail * disk.bsize; };
assert.ok(free() >= 10 * 1024 ** 3); assert.equal(existsSync(root), false);
const fixture = 'tests/nonfrontend-conformance/W6-retired-runtime-failure.spec.mjs';
const authors = ['red', 'fixed'].map(mode => {
  const dir = join(authorBase, 'retired-runtime-failure-' + mode + '-20261025');
  const candidate = join(dir, 'PilotDeck'), manifest = join(candidate, 'candidate-manifest.json');
  const receipt = json(join(dir, 'receipt.json')), files = json(manifest).files;
  assert.equal(receipt.tests, 3); assert.equal(receipt.passed, mode === 'red' ? 1 : 3);
  assert.equal(receipt.failed, mode === 'red' ? 2 : 0); assert.equal(files.length, 900);
  return { mode, dir, candidate, manifest, receipt, files };
});
assert.deepEqual(authors[0].files, authors[1].files);
const delta = authors[1].files.filter(file => !readFileSync(join(authors[0].candidate, file)).equals(readFileSync(join(authors[1].candidate, file))));
assert.deepEqual(delta, ['src/cli/ProjectRuntimeRegistry.ts']);
assert.ok(readFileSync(join(authors[0].candidate, fixture)).equals(readFileSync(join(authors[1].candidate, fixture))));
const provenance = authors.flatMap(author => [...author.files.map(file => join(author.candidate, file)), author.manifest,
  join(author.dir, 'receipt.json'), author.receipt.log]);
const controls = ['controls', 'baseline-controls', 'focused-controls'].map(mode => {
  const dir = join(authorBase, 'retired-runtime-failure-' + mode + '-20261025');
  const receipt = json(join(dir, 'receipt.json')); provenance.push(join(dir, 'receipt.json'), receipt.log);
  return { mode, receipt };
});
assert.equal(controls[0].receipt.passed, 30); assert.equal(controls[0].receipt.failed, 6);
assert.equal(controls[1].receipt.passed, 30); assert.equal(controls[1].receipt.failed, 6);
assert.equal(controls[2].receipt.passed, 13); assert.equal(controls[2].receipt.failed, 0);
const preserved = [...new Set(provenance)].map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
mkdirSync(root);
const executions = [];
for (const author of authors) {
  assert.ok(free() >= 10 * 1024 ** 3);
  const dir = join(root, author.mode), candidate = join(dir, 'candidate'); mkdirSync(candidate, { recursive: true });
  for (const file of author.files) {
    assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
    assert.ok(!file.startsWith('ui/') && !file.startsWith('apps/'));
    mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author.candidate, file), join(candidate, file));
  }
  symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
  const manifest = join(dir, 'candidate.json');
  writeFileSync(manifest, JSON.stringify({ author: author.candidate, candidate, files: author.files, delta,
    scope: 'Exact original frozen author candidate;borrowed dependencies read-only;historical source' }, null, 2));
  const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' };
  delete env.NODE_OPTIONS;
  for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out', W6_ARTIFACT_ROOT: 'runtime',
    XDG_CONFIG_HOME: 'xdg-config', XDG_CACHE_HOME: 'xdg-cache', XDG_DATA_HOME: 'xdg-data' })) {
    env[key] = join(dir, folder); mkdirSync(env[key]);
  }
  env.TMP = env.TEMP = env.TMPDIR;
  const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', fixture];
  const started_at = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 40000, maxBuffer: 4 * 1024 ** 2 });
  const log = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(dir, 'test.log'); writeFileSync(artifact, log);
  const counts = {};
  for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
  const evidence = ['prior-refusal', 'during-refusal', 'success'].map(mode => {
    const file = join(env.W6_ARTIFACT_ROOT, mode, 'evidence.json'); return { mode, file, value: existsSync(file) ? json(file) : null };
  });
  const drift = author.files.filter(file => !readFileSync(join(candidate, file)).equals(readFileSync(join(author.candidate, file))));
  const current_drift = author.files.filter(file => !existsSync(join(workspace, file)) || !readFileSync(join(candidate, file)).equals(readFileSync(join(workspace, file))));
  const receipt = { run_id: 'W5-W6-RETIRED-RUNTIME-FAILURE-' + author.mode.toUpperCase() + '-INDEPENDENT-20261025',
    started_at, finished_at: new Date().toISOString(), cwd: candidate, candidate: manifest, author: author.candidate,
    command: [process.execPath, ...args], exit_code: result.status, signal: result.signal, artifact, counts,
    passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)), failing: log.split('\n').filter(line => /^not ok \d+ - /.test(line)),
    source_files: author.files.length, delta, drift, current_drift, evidence,
    evidence_classification: author.mode === 'red' ? 'INDEPENDENTLY_REPRODUCED_HISTORICAL_PRODUCT_RED' : 'INDEPENDENTLY_VERIFIED_BOUNDED_HISTORICAL_REPAIR',
    whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED' };
  writeFileSync(join(dir, 'receipt.json'), JSON.stringify(receipt, null, 2));
  executions.push({ ...receipt, receipt: join(dir, 'receipt.json') });
  console.log(JSON.stringify({ mode: author.mode, counts, current_drift, drift, evidence }));
  assert.equal(result.status, author.mode === 'red' ? 1 : 0); assert.equal(result.signal, null);
  assert.deepEqual(counts, { tests: 3, pass: author.mode === 'red' ? 1 : 3, fail: author.mode === 'red' ? 2 : 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(drift, []);
  if (author.mode === 'fixed') for (const item of evidence) {
    const value = item.value; assert.ok(value); assert.equal(value.mode, item.mode);
    assert.equal(value.shutdownRejected, item.mode !== 'success'); assert.equal(value.originalRejected, item.mode !== 'success');
    assert.equal(value.identicalFailure, item.mode === 'success' ? null : true);
    assert.equal(value.oldState, item.mode === 'success' ? 'disposed' : 'retired');
    assert.equal(value.replacementState, 'disposed'); assert.deepEqual(value.disposals, [1, 2]);
  }
}
const author_changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || item.mtime_ms !== statSync(item.file).mtimeMs).map(item => item.file);
const summary = { executions, delta, author_changed, controls_provenance_only: controls.map(value => ({ mode: value.mode, tests: value.receipt.tests, passed: value.receipt.passed, failed: value.receipt.failed })),
  preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })), single_serial_runner: true,
  free_bytes_after: free(), whole_clause_pass: false,
  boundary: 'Exact historical red/fixed actual Gateway/runtime fixture only. Controlled provider cleanup prior/during shutdown,one replacement and success. Both refusal outcomes retain identical original cleanup Error after fix;failed old runtime remains retired. No forced/native resource recovery,provider business call,external effects,current whole closure or full mixed-control PASS. Existing controls13/13 and mixed30/36 are provenance only,not rerun.' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(summary, null, 2));
assert.deepEqual(author_changed, []); console.log(JSON.stringify({ runs: executions.length, delta, author_changed, free_bytes_after: summary.free_bytes_after }));
