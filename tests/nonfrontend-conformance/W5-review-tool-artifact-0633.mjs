import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const artifactBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const fixed = join(artifactBase, 'W6/remediation/repair278');
const root = join(artifactBase, 'W5/r0633-tool-artifact'); assert.ok(!existsSync(root)); mkdirSync(root);
const spec = 'tests/nonfrontend-conformance/W6-remediation-tool-artifact-lifecycle.spec.ts';
const selected = ['src/gateway/client/GatewayToolResultArtifactStore.ts', 'src/gateway/client/GatewayToolResultArtifactStorePort.ts',
  'src/gateway/client/GatewayAgentEventProjector.ts', 'src/gateway/client/GatewayAgentEventProjectorPort.ts',
  'src/gateway/client/InProcessGateway.ts', 'src/cli/LocalGatewayLifecycleBundle.ts', 'src/cli/LocalGatewayBootResources.ts', spec];
const json = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const originals = ['tool-artifact-lifecycle-red274.log', 'tool-artifact-lifecycle-red274.json',
  'tool-artifact-controls278.json', 'tool-artifact-controls278.log', 'build278.json'];
const preserved = originals.map(file => {
  const original = join(artifactBase, 'W6/remediation', file); const copy = join(root, file);
  copyFileSync(original, copy); return { original, copy, original_mtime: statSync(original).mtime.toISOString() };
});
const current_vs_278 = selected.map(file => ({ file, equal: readFileSync(join(cwd, file)).equals(readFileSync(join(fixed, file))) }));
assert.deepEqual(current_vs_278.filter(value => !value.equal).map(value => value.file), ['src/gateway/client/GatewayToolResultArtifactStore.ts']);
const receipts = [];
for (const [label, source] of [['repair278', fixed], ['current', cwd]]) {
  const runRoot = join(root, label); mkdirSync(runRoot); const files = new Set();
  function visit(file) {
    if (files.has(file)) return; files.add(file);
    const input = join(source, file); assert.ok(existsSync(input), input);
    const output = join(runRoot, file); mkdirSync(dirname(output), { recursive: true }); copyFileSync(input, output);
    for (const entry of ts.preProcessFile(readFileSync(input, 'utf8'), true, true).importedFiles) {
      if (!entry.fileName.startsWith('.')) continue;
      const requested = resolve(dirname(input), entry.fileName);
      const found = [requested.replace(/\.js$/, '.ts'), requested.replace(/\.js$/, '.tsx'), requested]
        .find(path => existsSync(path) && statSync(path).isFile());
      if (found?.startsWith(source + '/')) visit(found.slice(source.length + 1));
    }
  }
  selected.forEach(visit);
  json(join(runRoot, 'package.json'), { private: true, type: 'module' });
  symlinkSync(join(cwd, 'node_modules'), join(runRoot, 'node_modules'));
  const env = { TMPDIR: join(runRoot, 'tmp'), PILOT_HOME: join(runRoot, 'home'), PILOT_OUTPUT_DIR: join(runRoot, 'out'),
    PILOTDECK_TELEMETRY_ENABLED: '0' };
  for (const key of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
  const candidate = join(runRoot, 'candidate.json');
  json(candidate, { source, files: [...files], selected, current_vs_278, preserved,
    profile: 'W5 isolated source copy; serial node/tsx; controlled directory/write promises; borrowed workspace dependencies' });
  const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', spec];
  const started_at = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: runRoot, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 60000 });
  const artifact = join(runRoot, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
  const lines = (result.stdout ?? '').split('\n');
  const drift = [...files].filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(runRoot, file))));
  const receipt = { run_id: 'W5-0633-tool-artifact-' + label, author: 'W5', started_at, finished_at: new Date().toISOString(),
    cwd: runRoot, command: [process.execPath, ...args], env_overrides: env, exit_code: result.status, signal: result.signal,
    artifact, candidate, drift, current_vs_278, preserved,
    classification: 'INDEPENDENT_BOUNDED_REVIEW', passing: lines.filter(line => /^ok /.test(line)),
    failing: lines.filter(line => /^not ok /.test(line)), summary: lines.filter(line => /^# (tests|pass|fail|cancelled|skipped) /.test(line)),
    whole_clause_pass: false, independent_disposition: 'PENDING_W5_REVIEW' };
  json(join(runRoot, 'receipt.json'), receipt); receipts.push(receipt); console.log(JSON.stringify(receipt));
  if (result.status !== 0 || drift.length) break;
}
for (const item of preserved) {
  assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
  assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
}
const path = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl');
const runs = readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse);
for (const receipt of receipts) assert.ok(!runs.some(row => row.run_id === receipt.run_id));
writeFileSync(path, [...runs, ...receipts].map(JSON.stringify).join('\n') + '\n');
assert.equal(receipts.length, 2); for (const receipt of receipts) { assert.equal(receipt.exit_code, 0); assert.deepEqual(receipt.drift, []); }
