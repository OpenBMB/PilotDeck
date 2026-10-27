import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join } from 'node:path';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';
const startedAt = new Date().toISOString();
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]); assert.equal(names.length, 47);
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0533-host-reuse-a';
assert.ok(!existsSync(artifact)); mkdirSync(artifact);
const revision = 'e30d6bd77340af4a4d5dabc92392d879ecaf1ece';
const sources = ['src/sop/execution/SopExecutionHost.ts', 'src/sop/execution/SopExecutionClient.ts',
  'src/sop/execution/createSopNodeExecutor.ts', 'tests/sop/sop-v4-host.spec.ts', 'tests/sop/protocol-remediation-B.spec.ts'];
const comparisons = sources.map(file => {
  const saved = spawnSync('git', ['show', revision + ':' + file]); assert.equal(saved.status, 0);
  assert.ok(saved.stdout.equals(readFileSync(file)), file);
  const copy = join(artifact, file); mkdirSync(dirname(copy), { recursive: true }); copyFileSync(file, copy);
  return { file, source: revision, copy, byte_equal: true };
});
const original = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/W5-sop-enabled.log';
const lines = readFileSync(original, 'utf8').split('\n');
const oldNames = ['host retries a lost submit response without executing the leaf twice',
  'host shutdown aborts an active leaf and records unknown outcome without replay',
  'client rejects unknown execution fields before I/O', 'client awaits asynchronous binding validation before creating a run',
  'executor awaits binding validation before creating a node session',
  'B HTTP Runtime drains original Host receipt after cancel; aborted effect cannot retry'];
const anchors = oldNames.map(name => { const index = lines.findIndex(line => /^ok \d+ - /.test(line) && line.endsWith(name));
  assert.ok(index >= 0, name); return { name, line: index + 1, text: lines[index] }; });
const copy = join(artifact, 'W5-sop-enabled.log'); copyFileSync(original, copy);
assert.ok(readFileSync(original).equals(readFileSync(copy)));
const environment = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0533-managed-sop-env-b';
const pythonComparisons = [];
for (const entry of readdirSync('packages/sop-runtime/src', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith('.py')) continue;
  const file = join(entry.parentPath, entry.name); const relative = file.slice('packages/sop-runtime/src/'.length);
  const installed = join(environment, 'venv/lib/python3.11/site-packages', relative);
  const prepared = join(environment, 'package/src', relative);
  assert.ok(readFileSync(file).equals(readFileSync(installed)), file);
  assert.ok(readFileSync(file).equals(readFileSync(prepared)), file);
  const saved = join(artifact, file); mkdirSync(dirname(saved), { recursive: true }); copyFileSync(file, saved);
  pythonComparisons.push({ file, installed, prepared, copy: saved, byte_equal: true });
}
assert.ok(pythonComparisons.length > 0);
const reused = { run_id: 'W5-0533-host-exact-reuse-and-installed-source', author: 'W5', started_at: startedAt,
  finished_at: new Date().toISOString(), cwd, command: [process.execPath, 'tests/nonfrontend-conformance/W5-bind-managed-host-0533.mjs'],
  exit_code: 0, artifact: join(artifact, 'receipt.json'), classification: 'EXACT_NAMED_REUSE_AND_INSTALLED_SOURCE_COMPARISON',
  behavioral_tests_rerun: false, comparisons, pythonComparisons, anchors, original, copy,
  original_mtime: statSync(original).mtime.toISOString(), whole_clause_pass: false,
  remaining: 'Selected source/test equality only; dependencies outside selected paths and Gateway/real-provider/full-clause behavior are not certified.' };
writeFileSync(reused.artifact, JSON.stringify(reused, null, 2) + '\n');
const entries = [
  { id: 'W5-0533-managed-installed-sop', index: 45, suffix: 'ac',
    clauses: ['sop/MAN/BEHAVIOR', 'sop/LIFE/BEHAVIOR', 'sop/PERSIST/BEHAVIOR', 'sop/CONF/BEHAVIOR'],
    source: ['src/sop/execution/localSopV4.ts', 'packages/sop-runtime/src/staffdeck_sop_runtime/execution_api_v4.py'],
    covered: 'Offline installed package, actual managed uvicorn readiness, occupied endpoint refusal without adoption or DB creation, repeated stop, original DB restart and original requestId replay.',
    remaining: 'Local loopback installed-package helper, not full Gateway assembly, paid model, sidecar, native Linux/Windows, abrupt kill or power-loss proof.', first_fixture_red: 'W5-0503-local-ab' },
  { id: 'W5-0533-installed-host-original-receipt', index: 46, suffix: 'ad',
    clauses: ['sop/CALL/BEHAVIOR', 'sop/LIFE/BEHAVIOR', 'sop/ENTITY/BEHAVIOR', 'sop/PROJECTION/BEHAVIOR', 'sop/UNI-08/BEHAVIOR'],
    source: ['src/sop/execution/SopExecutionHost.ts', 'src/sop/execution/SopExecutionClient.ts'],
    covered: 'Actual Host and installed Runtime; post-commit lost response retries identical requestId and original lease, one leaf effect, shared dispose, same-sink original run/call observations, cold queries/scope refusal without more effects.',
    remaining: 'Leaf executor is injected local callback. Cold means reconstructed client over original live service; durable observation completeness, actual AgentLoop/model, crash window and Gateway composition remain separate.' },
].map(({ index, suffix, ...entry }) => {
  const run = runs.find(row => row.run_id === 'W5-0503-local-' + suffix); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.ok(run.passing.some(line => line.endsWith(names[index])));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [names[index]], test: spec, run_id: run.run_id,
    artifact: run.artifact, candidate: run.candidate, installed_source_evidence: reused.artifact,
    whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path;
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 45);
update(ledger, old.at(-1), old.at(-1) + '\n' + entries.map(JSON.stringify).join('\n'));
const reusedClauses = ['sop/CALL/BEHAVIOR', 'sop/LIFE/BEHAVIOR', 'sop/MAN/BEHAVIOR', 'sop/TYPES/BEHAVIOR'];
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const matches = entries.filter(entry => entry.clauses.includes(row.subrequirement_id));
  if (!matches.length && !reusedClauses.includes(row.subrequirement_id)) continue;
  if (matches.length) {
    row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
      original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
    row.continuation_0503.evidence.push(...matches);
  }
  if (reusedClauses.includes(row.subrequirement_id)) row.continuation_0533_host_reuse = {
    run_id: reused.run_id, artifact: reused.artifact, assertions: oldNames, whole_clause_pass: false,
    classification: reused.classification, remaining: reused.remaining };
  update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
const runLines = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n');
assert.ok(!runs.some(row => row.run_id === reused.run_id)); update(base + '/runs.jsonl', runLines.at(-1), runLines.at(-1) + '\n' + JSON.stringify(reused));
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
