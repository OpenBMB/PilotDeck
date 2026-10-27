import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const mode = process.argv[2]; assert.ok(['http-expired-rejection', 'module-reviewed-joint'].includes(mode));
const http = mode.startsWith('http');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const authorBase = join(artifacts, 'W6/remediation', mode + (http ? '-fixed' : '') + '-20261025');
const author = join(authorBase, 'PilotDeck'), manifest = join(author, 'candidate-manifest.json');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const selected = json(manifest), files = selected.files;
assert.equal(json(join(authorBase, 'receipt.json')).passed, 8);
let delta = [], reviewInputs = [], provenance = [];
if (http) {
  const redBase = join(artifacts, 'W6/remediation/http-expired-rejection-red-20261025'), red = join(redBase, 'PilotDeck');
  assert.deepEqual(json(join(red, 'candidate-manifest.json')).files, files);
  delta = files.filter(file => !readFileSync(join(author, file)).equals(readFileSync(join(red, file))));
  assert.deepEqual(delta, ['src/composition/HttpModuleClient.ts']);
  const before = read(join(red, delta[0])), after = read(join(author, delta[0]));
  assert.equal(after.replace('      timedOut ||= Date.now() >= deadline;\n', ''), before);
  assert.equal(json(join(redBase, 'receipt.json')).passed, 4); assert.equal(json(join(redBase, 'receipt.json')).failed, 4);
  const controls = join(artifacts, 'W6/remediation/http-expired-rejection-controls-20261025');
  assert.equal(json(join(controls, 'receipt.json')).passed, 46);
  reviewInputs = files.map(file => join(red, file));
  provenance = [join(red, 'candidate-manifest.json'), join(redBase, 'receipt.json'), join(redBase, 'http-expired-rejection-red-20261025.log'),
    join(controls, 'receipt.json'), join(controls, 'http-expired-rejection-controls-20261025.log')];
} else {
  assert.equal(files.length, 5);
  for (const input of selected.selected_inputs) assert.ok(readFileSync(input.source).equals(readFileSync(join(author, input.file))), input.file);
  const schemaReview = json(selected.schema_review), runtimeReview = json(selected.runtime_review);
  assert.deepEqual([schemaReview.independent_run.tests, schemaReview.independent_run.pass, schemaReview.independent_run.exit], [8, 8, 0]);
  assert.deepEqual(runtimeReview.runs.map(run => [run.exit_code, run.counts.pass]), [[0, 8], [0, 12]]);
  reviewInputs = selected.selected_inputs.map(input => input.source);
  provenance = [selected.schema_review, selected.runtime_review,
    join(workspace, 'docs/plan/nonfrontend-conformance/W6/remediation/module-response-schema-fixed-20261025.json')];
}
const root = join(artifacts, 'W5/private-' + mode + '-independent-20261025'), candidate = join(root, 'candidate');
const free = () => { const s = statfsSync(workspace); return s.bavail * s.bsize; };
assert.ok(free() >= 10 * 1024 ** 3); assert.equal(existsSync(root), false);
const preserved = [...new Set([...files.map(file => join(author, file)), manifest, join(authorBase, 'receipt.json'),
  join(authorBase, mode + (http ? '-fixed' : '') + '-20261025.log'), ...reviewInputs, ...provenance])]
  .map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(author, file), join(candidate, file));
}
const dependencies = http ? join(workspace, 'node_modules') : selected.dependencies;
symlinkSync(dependencies, join(candidate, 'node_modules'));
const resolutions = {};
if (!http) {
  const require = createRequire(join(candidate, 'package.json')), ajvRequire = createRequire(require.resolve('ajv/package.json'));
  for (const specifier of Object.keys(selected.resolutions)) {
    const path = realpathSync((specifier === 'tsx/package.json' || specifier === 'ajv/package.json' ? require : ajvRequire).resolve(specifier));
    resolutions[specifier] = { path, version: json(path).version };
  }
  assert.deepEqual(resolutions, selected.resolutions);
}
const candidatePath = join(root, 'candidate.json');
writeFileSync(candidatePath, JSON.stringify({ author, candidate, files, delta, dependencies, resolutions, selected_inputs: selected.selected_inputs,
  component_review_sources: http ? undefined : { schema: selected.schema_review, runtime: selected.runtime_review }, whole_clause_pass: false }, null, 2));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', PILOTDECK_TELEMETRY_DISABLED: '1' };
delete env.NODE_OPTIONS;
for (const [key, folder] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out', W6_ARTIFACT_ROOT: 'runtime' })) {
  env[key] = join(root, folder); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR;
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=20000', `tests/nonfrontend-conformance/W6-${mode}.spec.mjs`];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 30000, maxBuffer: 4 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(root, 'test.log'); writeFileSync(artifact, log);
const counts = {};
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const prefix = http ? 'W6_HTTP_EXPIRED_REJECTION ' : 'W6_MODULE_REVIEWED_JOINT ';
const observations = log.split('\n').filter(line => line.startsWith('# ' + prefix))
  .map(line => JSON.parse(line.slice(2 + prefix.length).replace(/\\#/g, '#').replace(/\\\\/g, '\\')));
if (!http) {
  const historical = json(provenance.at(-1)).discrepancies;
  assert.deepEqual(observations.slice(0, 4).map(row => row.value), historical.map(row => row.value));
  assert.deepEqual(historical.map(row => [row.schemaAccepted, row.runtime.ok]), [[false, true], [false, true], [true, false], [true, false]]);
  assert.deepEqual(observations.map(row => [row.schemaAccepted, row.runtime.ok]), [...Array.from({ length: 4 }, () => [false, false]), ...Array.from({ length: 4 }, () => [true, true])]);
}
const drift = files.filter(file => !readFileSync(join(candidate, file)).equals(readFileSync(join(author, file))));
const currentDrift = files.filter(file => !existsSync(join(workspace, file)) || !readFileSync(join(workspace, file)).equals(readFileSync(join(candidate, file))));
const changed = preserved.filter(item => !item.bytes.equals(readFileSync(item.file)) || item.mtime_ms !== statSync(item.file).mtimeMs).map(item => item.file);
const receipt = { run_id: 'W5-W6-' + mode.toUpperCase() + '-INDEPENDENT-20261025', started_at, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, artifact, candidate: candidatePath,
  counts, passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)), observations, delta, source_files: files.length,
  drift, current_drift: currentDrift, author_changed: changed,
  preserved: preserved.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })),
  author_controls_provenance_only: http ? 46 : undefined, free_bytes_after: free(), single_serial_runner: true,
  boundary: http ? 'Eight unchanged frozen assertions,mocked Date.now and injected rejecting fetch. Absolute deadline expiry before timer callback,classifier/outcome/identity/request count only. No real blocking duration,timer precision,monotonic/cross-process clock,hostile early settlement,remote cancellation/rollback or full lifecycle/schema authority.46 controls/strict author provenance only.'
    : 'Exact five-input joint candidate combines W8-reviewed W1 schema with W3-reviewed W4 protocol/runtime dependency. Four original JSON values and four valid controls only. Explicit retained r3 AJV/tsx dependencies equal author resolution. No full schema/runtime parity,optional metadata equivalence,version compatibility,type declaration closure,generator/handler/SDK authority or whole protocol acceptance.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ mode, counts, source_files: files.length, delta, drift, current_drift: currentDrift, author_changed: changed, observations: observations.length }));
assert.equal(result.status, 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: 8, pass: 8, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(observations.length, 8); assert.deepEqual(drift, []); assert.deepEqual(changed, []);
