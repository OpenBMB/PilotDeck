import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r1820-consumer-reuse-' + (process.argv[2] ?? 'a');
assert.ok(!existsSync(root)); mkdirSync(root);
const started_at = new Date().toISOString(), read = path => readFileSync(path, 'utf8');
const jsonl = path => read(path).trim().split('\n').map(JSON.parse);
const runs = jsonl(join(base, 'runs.jsonl')), local = jsonl(join(base, 'reviews/local-obligations-0503.jsonl'));
const clauses = jsonl(join(base, 'clauses.jsonl')), selected = new Map();
const definitions = [
  ['task/UNI-07/BEHAVIOR', ['W5-0533-task-pending-disposal-subscriptions'],
    'Admitted native task start holds disposal; late start/subscription refuse; original child termination and completion settle before subscribers close; repeated disposal does not replay.',
    'Injected detached child/exit only; successful native lifecycle, no physical process cleanup after failed disposal or other OS profile.'],
  ['goal/TYPES/BEHAVIOR', ['W5-0533-goal-controls', 'W5-0533-session-bundle-consumers'],
    'Original native Goal session handle, revisions1..9 and phase/CAS behavior; application SessionGoalBundle selects shared native transcript/projection and preserves borrowed ownership.',
    'Native domain/application type consumer only.1780 separately covers projection checkpoint versions; Module v2/Gateway/ACP envelopes remain separately owned and are not inferred.'],
  ['goal/EXT/BEHAVIOR', ['W5-0533-session-bundle-consumers', 'W5-0533-pending-session-commit'],
    'Actual session bundle uses original transcript/projection/observation and session fence; admitted append refusal leaves projection invisible and releases only queued successor.',
    'Local borrowed storage/owner interaction only; no complete resource graph, automatic recovery, external provider or full Gateway closure.'],
  ['plugins/PERSIST/BEHAVIOR', ['W5-0533-plugin-observation'],
    'Original Registry generation publication/retirement observation and lease drain are live-only; exact old plugin remains retained until original release.',
    'Registry does not persist activation history. Disk loading/staging has separate evidence; no durable plugin execution receipt or crash recovery.'],
  ['plugins/PROJECTION/BEHAVIOR', ['W5-0533-plugin-observation'],
    'Original generation publish/retire reaches selected live sink; list queries add no records; retirement only follows exact original lease release.',
    'Same live sink only; no durable historic completeness, fresh-sink query, pagination service or arbitrary observer refusal guarantee.'],
];
function cases(path) {
  return new Map(ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true).statements
    .filter(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression))
    .map(node => [node.expression.arguments[0]?.text, node.getText()]));
}
function select(id) {
  if (selected.has(id)) return selected.get(id);
  const entry = local.find(row => row.id === id), run = runs.find(row => row.run_id === entry?.run_id);
  assert.ok(entry && run); assert.ok([0, 1].includes(run.exit_code)); assert.deepEqual(run.drift, []);
  const current = cases(join(cwd, entry.test)), captured = cases(join(run.cwd, entry.test));
  for (const name of entry.assertions) { assert.equal(current.get(name), captured.get(name)); assert.ok(run.passing.some(line => line.endsWith(name))); }
  const source_comparisons = entry.source.map(file => {
    const captured = join(run.cwd, file); assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(captured)), file);
    return { file, captured, byte_equal: true };
  });
  const result = { entry_id: id, run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
    test: entry.test, assertions: entry.assertions, source_comparisons, selected_test_ast_equal: true,
    run_exit_code: run.exit_code, mixed_run_limit: run.exit_code ? 'Only selected passing name; other original failure retained.' : undefined };
  selected.set(id, result); return result;
}
const evidence = definitions.map(([id, ids, covered, remaining]) => {
  const row = clauses.find(row => row.subrequirement_id === id); assert.ok(row);
  return { subrequirement_id: id, selected_evidence: ids.map(select), covered, remaining,
    original_remaining_preserved: row.remaining, behavioral_tests_rerun: false, report: 'reviews/consumer-exact-reuse-1820.md',
    whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
});
let patch = '*** Begin Patch\n*** Add File: ' + join(base, 'reviews/consumer-exact-reuse-1820.jsonl') + '\n+' + evidence.map(JSON.stringify).join('\n+') + '\n';
for (const entry of evidence) {
  const row = clauses.find(row => row.subrequirement_id === entry.subrequirement_id), old = JSON.stringify(row);
  row.consumer_exact_reuse_1820 = entry;
  patch += '*** Update File: ' + join(base, 'clauses.jsonl') + '\n@@\n-' + old + '\n+' + JSON.stringify(row) + '\n';
}
patch += '*** End Patch\n'; execFileSync('apply_patch', [], { input: patch, stdio: ['pipe', 'inherit', 'inherit'] });
const receipt = { run_id: 'W5-1820-consumer-exact-reuse-' + (process.argv[2] ?? 'a'), author: 'W5', started_at,
  finished_at: new Date().toISOString(), exit_code: 0, classification: 'EXACT_SELECTED_CONSUMER_REUSE',
  artifact: join(root, 'receipt.json'), rows: evidence.length, unique_names: selected.size,
  attachments: evidence.reduce((sum, entry) => sum + entry.selected_evidence.length, 0), behavioral_tests_rerun: false,
  whole_clause_pass: false };
writeFileSync(receipt.artifact, JSON.stringify(receipt, null, 2) + '\n');
writeFileSync(join(base, 'runs.jsonl'), [...runs, receipt].map(JSON.stringify).join('\n') + '\n');
console.log(JSON.stringify(receipt));
