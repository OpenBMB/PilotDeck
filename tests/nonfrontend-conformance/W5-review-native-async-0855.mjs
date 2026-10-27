import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const artifactBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const source = join(artifactBase, 'W6/remediation/repair370');
const root = join(artifactBase, 'W5/r0855-native-async-' + (process.argv[2] ?? 'a')); assert.ok(!existsSync(root)); mkdirSync(root);
const supplemental = process.argv[3] === 'supplement';
const tests = supplemental ? ['tests/nonfrontend-conformance/W5-native-async-hosts-0905.spec.ts'] : ['tests/nonfrontend-conformance/W6-remediation-native-storage-async.spec.ts', 'tests/nonfrontend-conformance/W6-remediation-recovery-controls.spec.mjs',
  'tests/cli/gateway-session-history-bundle.spec.ts', 'tests/web/fork-session-storage-provider.spec.ts'];
const selected = ['src/gateway/storage/NativeSessionStorageAdapter.ts', 'src/cli/ProjectRuntimeRegistry.ts', 'src/cli/createLocalGateway.ts',
  'src/cli/GatewaySessionHistoryBundle.ts', 'src/web/server/forkSession.ts'];
const files = new Set();
function visit(file) {
  if (files.has(file)) return; files.add(file);
  const input = join(file === 'tests/nonfrontend-conformance/W5-native-async-hosts-0905.spec.ts' ? cwd : source, file); assert.ok(existsSync(input), input);
  const output = join(root, file); mkdirSync(dirname(output), { recursive: true }); copyFileSync(input, output);
  for (const entry of ts.preProcessFile(readFileSync(input, 'utf8'), true, true).importedFiles) {
    if (!entry.fileName.startsWith('.')) continue;
    const requested = resolve(dirname(input), entry.fileName);
    const found = [requested.replace(/\.js$/, '.ts'), requested.replace(/\.js$/, '.tsx'), requested].find(path => existsSync(path) && statSync(path).isFile());
    if (found?.startsWith(source + '/')) visit(found.slice(source.length + 1));
  }
}
[...tests, ...selected, 'tests/cli/E-phase3-dialog-recovery.spec.ts'].forEach(visit);
const json = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
json(join(root, 'package.json'), { private: true, type: 'module' }); symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
const preserved = ['native-storage-contract-red341.log', 'native-sync-retained370.log', 'native-async-controls370.log', 'build367.log'].map(file => {
  const original = join(artifactBase, 'W6/remediation', file); const copy = join(root, file); copyFileSync(original, copy);
  return { original, copy, original_mtime: statSync(original).mtime.toISOString() };
});
const currentComparison = selected.map(file => ({ file, equal: readFileSync(join(cwd, file)).equals(readFileSync(join(source, file))) }));
const candidate = join(root, 'candidate.json'); json(candidate, { source, files: [...files], selected, currentComparison, preserved,
  profile: 'Immutable repair370 source closure; borrowed dependencies; W5 private home/tmp/output; single serial Node runner; no shared build' });
const env = { TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out'), W6_ARTIFACT_ROOT: root, PILOTDECK_TELEMETRY_ENABLED: '0' };
for (const key of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', ...tests];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: root, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 60000 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n'); const drift = [...files].filter(file => !readFileSync(join(file === 'tests/nonfrontend-conformance/W5-native-async-hosts-0905.spec.ts' ? cwd : source, file)).equals(readFileSync(join(root, file))));
for (const item of preserved) { assert.ok(readFileSync(item.original).equals(readFileSync(item.copy))); assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime); }
const receipt = { run_id: 'W5-0855-native-async-' + (process.argv[2] ?? 'a'), author: 'W5', started_at, finished_at: new Date().toISOString(),
  cwd: root, command: [process.execPath, ...args], env_overrides: env, exit_code: result.status, signal: result.signal, artifact, candidate, drift, preserved,
  currentComparison, classification: 'INDEPENDENT_BOUNDED_REVIEW', passing: lines.filter(line => /^ok /.test(line)), failing: lines.filter(line => /^not ok /.test(line)),
  summary: lines.filter(line => /^# (tests|pass|fail|cancelled|skipped) /.test(line)), whole_clause_pass: false, independent_disposition: 'PENDING_W5_REVIEW',
  old_sync_defect_retained: true, current_whole_dependency_closure_accepted: false };
json(join(root, 'receipt.json'), receipt);
const ledger = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl'); const runs = readFileSync(ledger, 'utf8').trim().split('\n').map(JSON.parse);
assert.ok(!runs.some(row => row.run_id === receipt.run_id)); writeFileSync(ledger, [...runs, receipt].map(JSON.stringify).join('\n') + '\n');
console.log(JSON.stringify(receipt));
