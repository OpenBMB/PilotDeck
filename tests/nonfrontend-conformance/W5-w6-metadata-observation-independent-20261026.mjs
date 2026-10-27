import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const cleanupFailure = process.argv.includes('--cleanup-failure');
const out = path.join(artifacts, cleanupFailure
  ? 'W5/w6-metadata-cleanup-failure-independent-20261026'
  : 'W5/w6-metadata-observation-independent-20261026');
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const mode = process.argv[2];
assert.ok(['--freeze', '--run'].includes(mode));
const roots = ['src/extension/plugins/runtime/PluginRuntime.ts', 'src/cli/ProjectRuntimeRegistry.ts'];
const disk = () => { const s = fs.statfsSync(artifacts); const bytes = Number(s.bavail) * Number(s.bsize);
  assert.ok(bytes >= 10 * 1024 ** 3, '10 GiB free required'); return bytes; };
const capture = (candidate, entries) => entries.map(({ file }) => {
  const p = path.join(candidate, file), s = fs.statSync(p, { bigint: true });
  return { file, bytes: fs.readFileSync(p), mtime: String(s.mtimeNs) };
});
const drift = (candidate, entries) => entries.filter(e => !fs.readFileSync(path.join(candidate, e.file)).equals(e.bytes)
  || String(fs.statSync(path.join(candidate, e.file), { bigint: true }).mtimeNs) !== e.mtime).map(e => e.file);

if (mode === '--freeze') {
  assert.equal(fs.existsSync(out), false, 'Never overwrite review evidence');
  disk(); fs.mkdirSync(out);
  const stages = [];
  for (const [stage, letter] of [['red', 'a'], ['fixed', 'b']]) {
    const sourceRoot = path.join(artifacts, `W6/remediation/final-integration-successor-${letter}-20261026`);
    const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, 'inputs.json')));
    const source = path.join(sourceRoot, 'PilotDeck'), dir = path.join(out, stage), candidate = path.join(dir, 'PilotDeck');
    fs.mkdirSync(dir);
    const captured = capture(source, manifest.inputs);
    const copy = spawnSync('/bin/cp', ['-cR', source, candidate], { encoding: 'utf8' });
    assert.equal(copy.status, 0, copy.stderr);
    for (const e of captured) assert.ok(fs.readFileSync(path.join(candidate, e.file)).equals(e.bytes), e.file);
    assert.deepEqual(drift(source, captured), []);
    fs.copyFileSync(path.join(sourceRoot, 'inputs.json'), path.join(dir, 'author-inputs.json'));
    const metadata = { stage, source, candidate, inputs: manifest.inputs.map(({ file }) => file),
      sourceEvidence: captured.map(({ file, mtime }) => ({ file, mtime })),
      dependencies: manifest.dependencies, external_mutable_dependencies: true };
    fs.writeFileSync(path.join(dir, 'inputs.json'), JSON.stringify(metadata, null, 2));
    stages.push(metadata);
  }
  const differences = stages[0].inputs.filter(file => !fs.readFileSync(path.join(stages[0].candidate, file))
    .equals(fs.readFileSync(path.join(stages[1].candidate, file))));
  assert.deepEqual(differences.sort(), [...roots].sort());
  fs.writeFileSync(path.join(out, 'freeze.json'), JSON.stringify({ stages: stages.map(x => ({ stage: x.stage, source: x.source,
    candidate: x.candidate, input_count: x.inputs.length })), differences, available_bytes: disk() }, null, 2));
  console.log(JSON.stringify({ frozen: out, differences }));
} else {
  const results = [];
  for (const stage of ['red', 'fixed']) {
    const dir = path.join(out, stage), meta = JSON.parse(fs.readFileSync(path.join(dir, 'inputs.json')));
    assert.equal(fs.existsSync(path.join(dir, 'receipt.json')), false);
    const available = disk(), candidateBefore = capture(meta.candidate, meta.inputs.map(file => ({ file })));
    const sourceBefore = capture(meta.source, meta.inputs.map(file => ({ file })));
    for (const e of sourceBefore) assert.ok(fs.readFileSync(path.join(meta.candidate, e.file)).equals(e.bytes), e.file);
    const data = `/private/tmp/pd-w5-${cleanupFailure ? 'mofail' : 'mo'}-${stage}-20261026`;
    assert.equal(fs.existsSync(data), false, 'Fresh canonical short profile required');
    for (const p of ['home', 'pilot-home', 'tmp', 'scenes']) fs.mkdirSync(path.join(data, p), { recursive: true });
    const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin`, HOME: path.join(data, 'home'), PILOT_HOME: path.join(data, 'pilot-home'),
      TMPDIR: path.join(data, 'tmp'), W6_OWNER_ARTIFACT: path.join(data, 'scenes'),
      PILOTDECK_TELEMETRY_DISABLED: '1', NODE_ENV: 'test', TZ: 'UTC', TSX_DISABLE_CACHE: '1' };
    const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=120000',
      `--test-name-pattern=owner ${cleanupFailure ? 'mcp-cleanup-failure' : 'active-mcp'}$`, 'tests/nonfrontend-conformance/W6-native-owner.spec.mjs'];
    const started = new Date().toISOString();
    const run = spawnSync(node, args, { cwd: meta.candidate, env, encoding: 'utf8', timeout: 140000, maxBuffer: 8 * 1024 ** 2 });
    fs.writeFileSync(path.join(dir, 'stdout.log'), run.stdout ?? '');
    fs.writeFileSync(path.join(dir, 'stderr.log'), run.stderr ?? '');
    const sourceDrift = drift(meta.source, sourceBefore), candidateDrift = drift(meta.candidate, candidateBefore);
    const counts = Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped'].map(key => [key,
      Number((run.stdout ?? '').match(new RegExp(`^# ${key} (\\d+)$`, 'm'))?.[1] ?? -1)]));
    const receipt = { stage, candidate: meta.candidate, source: meta.source, input_count: meta.inputs.length,
      started, ended: new Date().toISOString(), exit_code: run.status, signal: run.signal,
      error: run.error?.message ?? null, counts, available_bytes: available, source_drift: sourceDrift, candidate_drift: candidateDrift,
      executable: node, args, data, external_mutable_dependencies: true, production_edits: [],
      whole_clause_pass: false, parent_acceptance: 0, final_union_accepted: false };
    fs.writeFileSync(path.join(dir, 'receipt.json'), JSON.stringify(receipt, null, 2));
    results.push(receipt);
    assert.deepEqual(sourceDrift, []); assert.deepEqual(candidateDrift, []);
    assert.equal(run.signal, null); assert.equal(counts.tests, 1);
    assert.equal(run.status, stage === 'red' ? 1 : 0);
    assert.equal(counts.pass, stage === 'red' ? 0 : 1);
    assert.equal(counts.fail, stage === 'red' ? 1 : 0);
  }
  fs.writeFileSync(path.join(out, 'receipt.json'), JSON.stringify({ results, production_differences: roots,
    unchanged_original_assertion: true, independent_review: true, whole_clause_pass: false,
    parent_acceptance: 0, final_union_accepted: false }, null, 2));
  console.log(JSON.stringify(results.map(({ stage, exit_code, counts, source_drift, candidate_drift }) =>
    ({ stage, exit_code, counts, source_drift, candidate_drift }))));
}
