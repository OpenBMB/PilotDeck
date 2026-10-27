import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const group = process.argv[2]; assert.ok(['469', '476'].includes(group));
const author = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const source = join(author, 'repair' + group);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r1620-boundaries' + group + '-' + (process.argv[3] ?? 'a');
assert.ok(!existsSync(root)); mkdirSync(root);
const prefix = 'tests/nonfrontend-conformance/';
const tests = (group === '469' ? ['W6-remediation-restart-path.spec.mjs', 'W6-remediation-update-client.spec.mjs']
  : ['W6-remediation-staffdeck-copy.spec.mjs', 'W6-remediation-permission-settings.spec.mjs']).map(file => prefix + file);
const configs = (group === '469' ? ['W6-update-runtime-original.config.mjs', 'W6-update-command-original.config.mjs']
  : ['W6-staffdeck-copy-original.config.mjs']).map(file => prefix + file);
const originals = group === '469' ? ['ui/server/services/updateRuntime.test.js', 'ui/server/services/webUpdateCommand.test.js']
  : ['ui/server/routes/staffdeck-copy.test.js'];
const files = new Set();
function copy(file) {
  if (files.has(file)) return false;
  files.add(file); mkdirSync(dirname(join(root, file)), { recursive: true }); copyFileSync(join(source, file), join(root, file)); return true;
}
function visit(file) {
  if (!copy(file) || !/\.[cm]?[jt]sx?$/.test(file)) return;
  for (const item of ts.preProcessFile(readFileSync(join(source, file), 'utf8'), true, true).importedFiles) {
    if (!item.fileName.startsWith('.')) continue;
    const requested = resolve(dirname(join(source, file)), item.fileName);
    const selected = [requested.replace(/\.js$/, '.ts'), requested.replace(/\.js$/, '.tsx'), requested]
      .find(path => existsSync(path) && statSync(path).isFile());
    if (selected?.startsWith(source + '/')) visit(selected.slice(source.length + 1));
  }
}
[...tests, ...configs, ...originals].forEach(visit);
if (group === '476') {
  // Permission fixture extracts one pure function; it never imports the bridge.
  copy('ui/server/pilotdeck-bridge.js'); visit('ui/server/routes/staffdeck-copy.js');
}
copy('package.json'); copy('ui/package.json');
symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
symlinkSync(join(cwd, 'ui/node_modules'), join(root, 'ui/node_modules'));
const json = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const comparisons = [...files].map(file => ({ file, current_equal: existsSync(join(cwd, file)) && readFileSync(join(cwd, file)).equals(readFileSync(join(source, file))) }));
const redLogs = group === '469' ? ['restart-path-red463.log', 'update-outcome-red467.log', 'update-original469.log']
  : ['copy-body-red471.log', 'permission-settings-red473.log', 'permission-default-red475.log'];
const preserved = redLogs.map(file => {
  const original = join(author, file), output = join(root, file); copyFileSync(original, output);
  return { original, copy: output, original_mtime: statSync(original).mtime.toISOString() };
});
const candidate = join(root, 'candidate.json'); json(candidate, { source, files: [...files], tests, configs, originals, comparisons, preserved,
  profile: 'Frozen W6 candidate import closure; W5-only fixtures/cache/output; serial Node and Vitest; borrowed dependencies; original authenticated DB fixture skipped' });
const env = { ...process.env, TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out'),
  W6_REMEDIATION_SNAPSHOT: root, W6_ARTIFACT_ROOT: root, W5_ARTIFACT_ROOT: root, PILOTDECK_TELEMETRY_ENABLED: '0' };
delete env.NODE_OPTIONS;
for (const key of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const commands = [['--test', '--test-concurrency=1', '--test-timeout=15000', ...tests],
  ...configs.map(file => ['ui/node_modules/vitest/vitest.mjs', 'run', '--config', file])];
const started_at = new Date().toISOString(), executions = [];
for (const [index, args] of commands.entries()) {
  const started = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 55000 });
  const artifact = join(root, 'test-' + index + '.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
  const lines = (result.stdout ?? '').split('\n');
  executions.push({ command: [process.execPath, ...args], started_at: started, finished_at: new Date().toISOString(), exit_code: result.status,
    signal: result.signal, artifact, passing: lines.filter(line => /^ok /.test(line)), failing: lines.filter(line => /^not ok /.test(line)),
    summary: lines.filter(line => /^# (tests|pass|fail|cancelled|skipped) |Test Files |Tests /.test(line)) });
}
const drift = [...files].filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(root, file))));
for (const item of preserved) { assert.ok(readFileSync(item.original).equals(readFileSync(item.copy))); assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime); }
const receipt = { run_id: 'W5-1620-boundaries' + group + '-' + (process.argv[3] ?? 'a'), author: 'W5', started_at,
  finished_at: new Date().toISOString(), cwd: root, source, candidate, executions, drift, comparisons, preserved,
  exit_code: executions.every(run => run.exit_code === 0) && !drift.length ? 0 : 1,
  classification: 'INDEPENDENT_BOUNDED_REVIEW', independent_disposition: 'PENDING_W5_REVIEW', whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false, artifact: join(root, 'receipt.json') };
json(receipt.artifact, receipt);
const ledger = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl');
const runs = readFileSync(ledger, 'utf8').trim().split('\n').map(JSON.parse); assert.ok(!runs.some(row => row.run_id === receipt.run_id));
writeFileSync(ledger, [...runs, receipt].map(JSON.stringify).join('\n') + '\n');
console.log(JSON.stringify(receipt)); process.exitCode = receipt.exit_code;
