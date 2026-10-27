import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const authorBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const source = join(authorBase, 'repair407');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r1210-entrypoint407-' + (process.argv[2] ?? 'a');
assert.ok(!existsSync(root)); mkdirSync(root);
const files = ['docker-entrypoint.sh', 'tests/nonfrontend-conformance/W6-remediation-entrypoint-config.spec.mjs', 'package.json'];
const comparisons = files.map(file => {
  const output = join(root, file); mkdirSync(join(output, '..'), { recursive: true }); copyFileSync(join(source, file), output);
  return { file, current_equal: readFileSync(join(cwd, file)).equals(readFileSync(join(source, file))) };
});
const preserved = ['entrypoint-config-red399.log', 'entrypoint-timeout-red401.log', 'entrypoint-model-red403.log',
  'entrypoint-write-red405.log', 'entrypoint-config404.log', 'entrypoint-config406.log', 'entrypoint-config407.log'].map(file => {
  const original = join(authorBase, file), copy = join(root, file); copyFileSync(original, copy);
  return { original, copy, original_mtime: statSync(original).mtime.toISOString() };
});
symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
const json = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const candidate = join(root, 'candidate.json'); json(candidate, { source, files, comparisons, preserved,
  profile: 'Immutable repair407 script and original13 controls; real Bash/Node/YAML; W5-only home/tmp/out; final launch intercepted; borrowed dependencies read-only' });
const env = { ...process.env, TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out'),
  W6_ARTIFACT_ROOT: join(root, 'tmp'), W5_ARTIFACT_ROOT: root, PILOTDECK_TELEMETRY_ENABLED: '0' };
delete env.NODE_OPTIONS;
for (const key of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
json(join(env.TMPDIR, 'package.json'), { private: true, type: 'commonjs' });
const args = ['--test', '--test-concurrency=1', '--test-timeout=10000', files[1]];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 55000 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n');
const drift = files.filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(root, file))));
for (const item of preserved) {
  assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
  assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
}
const receipt = { run_id: 'W5-1210-entrypoint407-' + (process.argv[2] ?? 'a'), author: 'W5', started_at,
  finished_at: new Date().toISOString(), cwd: root, command: [process.execPath, ...args],
  env_overrides: Object.fromEntries(['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR', 'W6_ARTIFACT_ROOT'].map(key => [key, env[key]])),
  exit_code: result.status, signal: result.signal, artifact, candidate, drift, preserved, comparisons,
  passing: lines.filter(line => /^ok /.test(line)), failing: lines.filter(line => /^not ok /.test(line)),
  summary: lines.filter(line => /^# (tests|pass|fail|cancelled|skipped) /.test(line)),
  classification: 'INDEPENDENT_BOUNDED_REVIEW', independent_disposition: 'PENDING_W5_REVIEW',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
json(join(root, 'receipt.json'), receipt);
const ledger = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl');
const runs = readFileSync(ledger, 'utf8').trim().split('\n').map(JSON.parse);
assert.ok(!runs.some(row => row.run_id === receipt.run_id));
writeFileSync(ledger, [...runs, receipt].map(JSON.stringify).join('\n') + '\n');
console.log(JSON.stringify(receipt));
