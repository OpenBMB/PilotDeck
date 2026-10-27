import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const artifactBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const authorBase = join(artifactBase, 'W6/remediation'); const source = join(authorBase, 'repair404');
const group = process.argv[2]; assert.ok(['controls', 'original', 'entrypoint'].includes(group));
const root = join(artifactBase, 'W5/r1120-' + group + '-' + (process.argv[3] ?? 'a')); assert.ok(!existsSync(root)); mkdirSync(root);
const specs = ['tests/nonfrontend-conformance/W6-remediation-supervisor-reentry.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-supervisor-managed.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-supervisor-readiness.spec.mjs'];
const tests = group === 'controls' ? specs : group === 'original' ? ['ui/server/webRuntimeSupervisor.test.js'] : ['tests/nonfrontend-conformance/W6-remediation-entrypoint-config.spec.mjs'];
const selected = group === 'entrypoint' ? ['docker-entrypoint.sh', ...tests] : ['ui/server/webRuntimeSupervisor.js', ...specs, 'ui/server/webRuntimeSupervisor.test.js',
  'ui/server/utils/processTree.js', 'ui/server/utils/processScope.cjs', 'ui/server/utils/processGuardian.cjs', 'ui/server/utils/processIdentity.cjs'];
const comparisons = selected.map(file => ({ file, current_equal: readFileSync(join(cwd, file)).equals(readFileSync(join(source, file))),
  author398_equal: group === 'entrypoint' ? null : readFileSync(join(authorBase, 'repair398', file)).equals(readFileSync(join(source, file))) }));
if (group !== 'entrypoint') comparisons.forEach(item => assert.equal(item.author398_equal, true, item.file));
const files = new Set();
function visit(file) {
  if (files.has(file)) return; files.add(file);
  const input = join(source, file); assert.ok(existsSync(input), input); const output = join(root, file);
  mkdirSync(dirname(output), { recursive: true }); copyFileSync(input, output);
  if (!/\.[cm]?jsx?$/.test(file)) return;
  const text = readFileSync(input, 'utf8');
  const imports = [...ts.preProcessFile(text, true, true).importedFiles.map(item => item.fileName), ...[...text.matchAll(/require\(['"](\.[^'"]+)['"]\)/g)].map(item => item[1])];
  for (const requested of imports) {
    if (!requested.startsWith('.')) continue; const inputPath = resolve(dirname(input), requested);
    if (existsSync(inputPath) && statSync(inputPath).isFile() && inputPath.startsWith(source + '/')) visit(inputPath.slice(source.length + 1));
  }
}
[...tests, ...selected, ...(group === 'entrypoint' ? [] : ['ui/server/utils/catchLog.cjs'])].forEach(visit);
if (group === 'original') visit('products/pilotdeck-staffdeck-sop/profiles/native.yaml');
const json = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
copyFileSync(join(source, 'package.json'), join(root, 'package.json'));
symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
if (group === 'original') {
  symlinkSync(join(cwd, 'ui/node_modules'), join(root, 'ui/node_modules'));
  writeFileSync(join(root, 'vitest.config.mjs'), `export default { cacheDir: ${JSON.stringify(join(root, 'vite-cache'))}, test: { environment: 'node', maxWorkers: 1, fileParallelism: false, testTimeout: 15000, hookTimeout: 15000, cache: false, include: ['ui/server/webRuntimeSupervisor.test.js'] } };\n`);
}
const preserved = (group === 'entrypoint' ? ['entrypoint-config-red399.log', 'entrypoint-timeout-red401.log', 'entrypoint-model-red403.log', 'entrypoint-config404.log']
  : ['supervisor-readiness-red374.log', 'supervisor-generation-red376.log', 'supervisor-stop-red378.log', 'supervisor-critical-red380.log', 'supervisor-managed-red389.log', 'supervisor-reentry-red391.log', 'supervisor-kill-red393.log', 'supervisor-launch-red395.log', 'supervisor-retiring-red397.log', 'supervisor-controls398.log', 'supervisor-original398.log']).map(file => {
  const original = join(authorBase, file); const copy = join(root, file); copyFileSync(original, copy);
  return { original, copy, original_mtime: statSync(original).mtime.toISOString() };
});
const candidate = join(root, 'candidate.json'); json(candidate, { source, files: [...files], tests, comparisons, preserved,
  profile: 'Immutable repair404 selected closure; supervisor398 equality; borrowed dependencies; W5-only home/tmp/out/cache; serial runner; controlled native macOS process tests only' });
const env = { ...process.env, TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out'), W6_ARTIFACT_ROOT: root, W5_ARTIFACT_ROOT: root, PILOTDECK_TELEMETRY_ENABLED: '0' };
for (const name of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[name]);
if (group === 'entrypoint') {
  json(join(env.TMPDIR, 'package.json'), { private: true, type: 'commonjs' });
  env.W6_ARTIFACT_ROOT = env.TMPDIR;
}
delete env.W6_SUPERVISOR_BASELINE;
const args = group === 'original' ? [join(cwd, 'ui/node_modules/vitest/vitest.mjs'), 'run', '--config', 'vitest.config.mjs', 'ui/server/webRuntimeSupervisor.test.js']
  : ['--test', '--test-concurrency=1', '--test-timeout=10000', ...tests];
const started_at = new Date().toISOString(); const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 55000 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n'); const drift = [...files].filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(root, file))));
for (const item of preserved) { assert.ok(readFileSync(item.original).equals(readFileSync(item.copy))); assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime); }
const receipt = { run_id: 'W5-1120-' + group + '-' + (process.argv[3] ?? 'a'), author: 'W5', started_at, finished_at: new Date().toISOString(), cwd: root,
  command: [process.execPath, ...args], env_overrides: Object.fromEntries(['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR', 'W6_ARTIFACT_ROOT'].map(key => [key, env[key]])),
  exit_code: result.status, signal: result.signal, artifact, candidate, drift, preserved, comparisons,
  passing: lines.filter(line => /^ok /.test(line)), failing: lines.filter(line => /^not ok /.test(line)),
  summary: lines.filter(line => /^# (tests|pass|fail|cancelled|skipped) /.test(line) || /Test Files|Tests /.test(line)),
  classification: 'INDEPENDENT_BOUNDED_REVIEW', independent_disposition: 'PENDING_W5_REVIEW', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
json(join(root, 'receipt.json'), receipt);
const ledger = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl'); const runs = readFileSync(ledger, 'utf8').trim().split('\n').map(JSON.parse);
assert.ok(!runs.some(row => row.run_id === receipt.run_id)); writeFileSync(ledger, [...runs, receipt].map(JSON.stringify).join('\n') + '\n');
console.log(JSON.stringify(receipt));
