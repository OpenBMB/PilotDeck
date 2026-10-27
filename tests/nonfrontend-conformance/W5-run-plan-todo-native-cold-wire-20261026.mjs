import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const sourceRoot = path.join(artifacts, 'W6/remediation/final-integration-successor-b-20261026');
const source = path.join(sourceRoot, 'PilotDeck');
const out = path.join(artifacts, 'W5/plan-todo-native-cold-wire-20261026');
assert.equal(fs.existsSync(out), false);
const available = fs.statfsSync(artifacts); assert.ok(Number(available.bavail) * Number(available.bsize) >= 10 * 1024 ** 3);
const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, 'inputs.json')));
const capture = (root, inputs) => inputs.map(file => ({ file, bytes: fs.readFileSync(path.join(root, file)),
  mtime: String(fs.statSync(path.join(root, file), { bigint: true }).mtimeNs) }));
const drift = (root, inputs) => inputs.filter(e => !fs.readFileSync(path.join(root, e.file)).equals(e.bytes)
  || String(fs.statSync(path.join(root, e.file), { bigint: true }).mtimeNs) !== e.mtime).map(e => e.file);
const before = capture(source, manifest.inputs.map(e => e.file));
fs.mkdirSync(out);
const candidate = path.join(out, 'PilotDeck'), clone = spawnSync('/bin/cp', ['-cR', source, candidate], { encoding: 'utf8' });
assert.equal(clone.status, 0, clone.stderr);
const test = 'tests/nonfrontend-conformance/W5-plan-todo-native-cold-wire-20261026.spec.ts';
fs.copyFileSync(path.join(workspace, test), path.join(candidate, test), fs.constants.COPYFILE_EXCL);
const inputs = [...manifest.inputs.map(e => e.file), test], frozen = capture(candidate, inputs);
fs.copyFileSync(path.join(sourceRoot, 'inputs.json'), path.join(out, 'author-inputs.json'));
fs.copyFileSync(new URL(import.meta.url), path.join(out, 'runner.mjs'));
const data = '/private/tmp/pd-w5-ptcold-20261026'; assert.equal(fs.existsSync(data), false);
for (const d of ['home', 'pilot-home', 'tmp', 'storage']) fs.mkdirSync(path.join(data, d), { recursive: true });
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin`, HOME: path.join(data, 'home'), PILOT_HOME: path.join(data, 'pilot-home'),
  TMPDIR: path.join(data, 'tmp'), W5_ARTIFACT_ROOT: path.join(data, 'storage'),
  NODE_ENV: 'test', TSX_DISABLE_CACHE: '1', TZ: 'UTC', PILOTDECK_TELEMETRY_DISABLED: '1' };
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', test];
const started = new Date().toISOString();
const run = spawnSync(node, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 5 * 1024 ** 2 });
fs.writeFileSync(path.join(out, 'test.log'), (run.stdout ?? '') + (run.stderr ?? ''));
const counts = Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped'].map(k => [k,
  Number((run.stdout ?? '').match(new RegExp(`^# ${k} (\\d+)$`, 'm'))?.[1] ?? -1)]));
const observations = path.join(data, 'storage/observations.json');
if (fs.existsSync(observations)) fs.copyFileSync(observations, path.join(out, 'observations.json'));
const receipt = { source, candidate, inputs: inputs.length, input_files: inputs, dependency_boundary: manifest.dependencies,
  external_mutable_dependencies: true, executable: node, args, env, started, ended: new Date().toISOString(),
  exit_code: run.status, signal: run.signal, error: run.error?.message ?? null, counts,
  source_drift: drift(source, before), candidate_drift: drift(candidate, frozen),
  observations: fs.existsSync(observations) ? observations : null, production_edits: [],
  whole_clause_pass: false, parent_acceptance: 0, final_union_accepted: false };
fs.writeFileSync(path.join(out, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ exit_code: run.status, counts, observations: receipt.observations,
  source_drift: receipt.source_drift, candidate_drift: receipt.candidate_drift }));
assert.deepEqual(receipt.source_drift, []); assert.deepEqual(receipt.candidate_drift, []);
assert.equal(run.signal, null);
assert.equal(fs.existsSync(observations), true, 'Requirement observations must be captured before failure');
assert.equal(run.status, 0, 'Native PlanTodo durable cold-query requirement remains red');
