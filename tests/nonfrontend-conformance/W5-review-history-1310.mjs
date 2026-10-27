import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const authorBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const source = join(authorBase, 'repair435');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r1310-history435-' + (process.argv[2] ?? 'a');
assert.ok(!existsSync(root)); mkdirSync(root);
const tests = ['tests/nonfrontend-conformance/W6-remediation-history-subagent-turn.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-history-relative-path.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-history-token-provenance.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-history-original.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-subagent-identity-e2e.spec.mjs'];
const files = new Set();
function visit(file) {
  if (files.has(file)) return; files.add(file);
  const input = join(source, file), output = join(root, file); assert.ok(existsSync(input), input);
  mkdirSync(dirname(output), { recursive: true }); copyFileSync(input, output);
  if (!/\.[cm]?[jt]sx?$/.test(file)) return;
  for (const item of ts.preProcessFile(readFileSync(input, 'utf8'), true, true).importedFiles) {
    if (!item.fileName.startsWith('.')) continue;
    const requested = resolve(dirname(input), item.fileName);
    const selected = [requested.replace(/\.js$/, '.ts'), requested.replace(/\.js$/, '.tsx'), requested]
      .find(path => existsSync(path) && statSync(path).isFile());
    if (selected?.startsWith(source + '/')) visit(selected.slice(source.length + 1));
  }
}
[...tests, 'tests/web/subagent-history-state.spec.ts', 'tests/web/subagent-history-storage-provider.spec.ts', 'tests/web/read-session-status-i18n.spec.ts', 'tests/cli/session-subagent-transcript-bundle.spec.ts'].forEach(visit);
const json = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
copyFileSync(join(source, 'package.json'), join(root, 'package.json'));
symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
const comparisons = ['src/agent/runtime/AgentRuntimeDependencies.ts', 'src/cli/SessionSubagentTranscriptBundle.ts', 'src/web/server/readSessionMessages.ts', 'src/session/transcript/TranscriptEntry.ts', 'src/session/transcript/JsonlTranscriptWriter.ts', 'src/session/transcript/InMemoryTranscriptWriter.ts', 'src/agent/sub/OneShotSubagentPort.ts', ...tests].map(file => ({ file, current_equal: readFileSync(join(cwd, file)).equals(readFileSync(join(source, file))) }));
const preserved = ['history-started-red431.log', 'history-controls435.log', 'subagent-identity-e2e433.log', 'subagent-identity-e2e434.log', 'build433.log'].map(file => {
  const original = join(authorBase, file), copy = join(root, file); copyFileSync(original, copy);
  return { original, copy, original_mtime: statSync(original).mtime.toISOString() };
});
const candidate = join(root, 'candidate.json'); json(candidate, { source, files: [...files], tests, comparisons, preserved,
  profile: 'Immutable repair435 TS/JS import closure plus dynamic original history/bundle sources; serial Node/tsx; W5-only outputs; borrowed dependencies' });
const env = { ...process.env, TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out'),
  W6_ARTIFACT_ROOT: root, W5_ARTIFACT_ROOT: root, PILOTDECK_TELEMETRY_ENABLED: '0' }; delete env.NODE_OPTIONS;
for (const key of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', ...tests];
const started_at = new Date().toISOString(); const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 59000 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n'); const drift = [...files].filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(root, file))));
for (const item of preserved) { assert.ok(readFileSync(item.original).equals(readFileSync(item.copy))); assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime); }
const receipt = { run_id: 'W5-1310-history435-' + (process.argv[2] ?? 'a'), author: 'W5', started_at, finished_at: new Date().toISOString(),
  cwd: root, command: [process.execPath, ...args], exit_code: result.status, signal: result.signal, artifact, candidate, drift, preserved, comparisons,
  passing: lines.filter(line => /^ok /.test(line)), failing: lines.filter(line => /^not ok /.test(line)),
  summary: lines.filter(line => /^# (tests|pass|fail|cancelled|skipped) /.test(line)), classification: 'INDEPENDENT_BOUNDED_REVIEW',
  independent_disposition: 'PENDING_W5_REVIEW', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
json(join(root, 'receipt.json'), receipt);
const ledger = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl'); const runs = readFileSync(ledger, 'utf8').trim().split('\n').map(JSON.parse);
assert.ok(!runs.some(row => row.run_id === receipt.run_id)); writeFileSync(ledger, [...runs, receipt].map(JSON.stringify).join('\n') + '\n');
console.log(JSON.stringify(receipt));
