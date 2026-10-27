import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r1650-domain-reuse-' + (process.argv[2] ?? 'a');
assert.ok(!existsSync(root)); mkdirSync(root);
const started_at = new Date().toISOString();
const read = path => readFileSync(path, 'utf8');
const jsonl = path => read(path).trim().split('\n').map(JSON.parse);
const runs = jsonl(join(base, 'runs.jsonl')), clauses = jsonl(join(base, 'clauses.jsonl'));
const ledger = 'reviews/local-obligations-0503.jsonl';
const local = jsonl(join(base, ledger));
const byId = id => { const entry = local.find(row => row.id === id); assert.ok(entry, id); return entry; };
const definitions = [];
const add = (module, keys, ids, covered, remaining, anchors) => {
  for (const key of keys.split(' ')) definitions.push({ subrequirement_id: `${module}/${key}/BEHAVIOR`, ids, covered, remaining, anchors });
};
add('task', 'A2A UNI-01 UNI-05', ['W5-0503-task-query', 'W5-0533-native-world-task', 'W5-0533-native-task-tools'],
  'Original task/project/session/agent identity, durable pending admission before shell acquisition, original output and completion, cold project read without respawn, actual native darwin child and public scoped task tools.',
  'BackgroundTaskPort does not promise agent-message A2A. Darwin native child and injected stop fixture do not establish Linux/Windows cleanup, real process-group kill or all callers.',
  [['src/task/runtime/BackgroundTaskRuntime.ts', 'private observeTask'], ['src/task/runtime/BackgroundTaskRuntime.ts', 'dispose(): Promise<void>']]);
add('task', 'UNI-02 UNI-06 UNI-08', ['W5-0503-task-query', 'W5-0533-task-pending-disposal-subscriptions'],
  'Original live task facts share the selected sink with exact task identity; cold owner adds a restored observation and later queries add none. Disposal drains admitted provider/exit and closes completion subscriptions.',
  'Restored observation is newly live, not durable historic completion replay. Same-sink cross-domain and fresh-sink historic completeness remain unproved for task.',
  [['src/task/runtime/BackgroundTaskRuntime.ts', 'private observeTask'], ['src/task/runtime/BackgroundTaskRuntime.ts', 'this.completionEvents.emit(event)']]);
add('goal', 'UNI-01 UNI-05 UNI-07', ['W5-0503-goal-todo-observation', 'W5-0533-goal-controls', 'W5-0533-pending-session-commit'],
  'One stable session handle, original transcript append before projection/observation, queued refusal releases only successor, original goal identity and exact revision1..9 controls/CAS; reads append nothing.',
  'Selected local native/in-memory transcript cases only; no new whole checkpoint-validation, external replacement, Gateway or transport guarantee.',
  [['src/goal/runtime/NativeGoalRuntime.ts', 'private async append'], ['src/goal/runtime/NativeGoalRuntime.ts', 'this.mutationTail = run.then']]);
add('goal', 'UNI-04', ['W5-0533-session-bundle-consumers'],
  'Actual SessionGoalBundle selects native goal runtime using original session storage/projection and observation; exact original goal ID/session fence and borrowed writer remains usable.',
  'Local bundle consumer only; no full Gateway createSession dependency closure or external provider profile.',
  [['src/cli/SessionGoalBundle.ts', 'goalManager: createNativeGoalRuntime']]);
add('plan-todo', 'ENTITY UNI-05', ['W5-0503-goal-todo-observation', 'W5-0533-todo-controls'],
  'Original todo IDs/merge/completion, approved plan initialization gate, ten-call progress reminder, read-only/no-op controls and original session facts/correlation.',
  'No complete external schema/checkpoint matrix; MC02 type authority and real sidecar ACK-loss remain separate.',
  [['src/plan-todo/runtime/NativePlanTodoRuntime.ts', 'private mutationTail'], ['src/plan-todo/runtime/NativePlanTodoRuntime.ts', 'private observe']]);
add('plan-todo', 'UNI-01', ['W5-0503-goal-todo-observation', 'W5-0533-pending-session-commit'],
  'Native command handles borrow original transcript/projection; pending/refused append is invisible and only queued successor commits one exact session/turn fact and observation.',
  'Host cache authority only partially bounded by1550/1560; PT01 stale concurrent refresh remains open. No real socket ACK-loss claim.',
  [['src/plan-todo/runtime/NativePlanTodoRuntime.ts', 'this.mutationTail = run.then'], ['src/agent/modules/capability/hostPlanTodoPort.ts', 'snapshot =']]);
add('workflow', 'ENTITY UNI-01 UNI-03 UNI-05', ['W5-0503-workflow-query', 'W5-0533-workflow-durable-controls', 'W5-0533-workflow-composition-consumer'],
  'Original run/owner/step identity and five committed native JSONL facts, original adapter effect exactly once across settled restore/query, paused cold restore resumes only remaining step and wrong owner refuses.',
  'These cases do not cover every malformed JSONL schema or observer-copy failure branch. Source append/notify ordering is inspected; failed-cancel drain remains WF02.',
  [['src/workflow/runtime/WorkflowRun.ts', 'private append(type:'], ['src/workflow/runtime/WorkflowRun.ts', 'this.notify(committed)']]);
add('workflow', 'TYPES RUNTIME UNI-04', ['W5-0533-workflow-composition-consumer'],
  'Actual composeWorkflow returns run/control handles forwarding original status/start/pause/resume/cancel/dispose, original owner-bound durable store and settled restore without replay.',
  'Public caller-selected library composition; not Gateway selection or external adapter interoperability. Runtime source typing is not complete public type conformance.',
  [['src/workflow/runtime/WorkflowComposition.ts', 'export async function composeWorkflow'], ['src/workflow/runtime/WorkflowControl.ts', 'constructor(private readonly run:']]);
add('workflow', 'UNI-02 UNI-06 UNI-08', ['W5-0503-workflow-query'],
  'Five committed actions reach original shared sink with run correlation. New durable provider restores exact snapshot; settled start and queries leave original records/effect/event counts unchanged.',
  'Existing same sink is reused, not a newly durable shared history service. Cross-domain ordering, fresh-sink historic completeness and callback failure isolation require other evidence.',
  [['src/workflow/runtime/WorkflowRun.ts', 'private notify(event:'], ['src/workflow/runtime/WorkflowRun.ts', 'observer(structuredClone(event))']]);
add('workflow', 'UNI-07', ['W5-0533-workflow-durable-controls'],
  'Success-path disposal caches original promise, aborts original step, remains pending until held completion, commits cancellation once and prevents run completion/replay.',
  '1570 confirms WF02 when cancel-request append refuses: success-path reuse does not close failed-cancel drain. Multiwriter/distributed leases are not promised.',
  [['src/workflow/runtime/WorkflowRun.ts', 'dispose(): Promise<void>']]);

function cases(path) {
  return new Map(ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true).statements
    .filter(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression))
    .map(node => [node.expression.arguments[0]?.text, node.getText()]));
}
const evidence = definitions.map(item => {
  const row = clauses.find(row => row.subrequirement_id === item.subrequirement_id); assert.ok(row);
  const selected_evidence = item.ids.map(id => {
    const entry = byId(id), run = runs.find(row => row.run_id === entry.run_id); assert.ok(run);
    assert.ok([0, 1].includes(run.exit_code)); assert.deepEqual(run.drift, []);
    const current = cases(join(cwd, entry.test)), captured = cases(join(run.cwd, entry.test));
    for (const name of entry.assertions) { assert.equal(current.get(name), captured.get(name)); assert.ok(run.passing.some(line => line.endsWith(name))); }
    for (const file of entry.source) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
    return { entry_id: id, ledger, run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, assertions: entry.assertions,
      source_comparisons: entry.source.map(file => ({ file, captured: join(run.cwd, file), byte_equal: true })), selected_test_ast_equal: true,
      run_exit_code: run.exit_code, mixed_run_limit: run.exit_code ? 'Only selected passing names accepted; other preserved failures are not promoted.' : undefined };
  });
  const source_anchors = item.anchors.map(([file, needle]) => {
    const lines = read(join(cwd, file)).split('\n'), index = lines.findIndex(line => line.includes(needle)); assert.ok(index >= 0, file + ':' + needle);
    return { file, line: index + 1, text: lines[index] };
  });
  return { subrequirement_id: item.subrequirement_id, requirement_preserved: row.requirement, classification_preserved: row.classification,
    original_remaining_preserved: row.remaining, selected_evidence, source_anchors, covered: item.covered, remaining: item.remaining,
    behavioral_tests_rerun: false, disposition: 'EXACT_SELECTED_CASE_REUSE_WITH_LIMITS', report: 'reviews/domain-exact-reuse-1650.md',
    whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
});
assert.equal(new Set(evidence.map(row => row.subrequirement_id)).size, evidence.length);
let patch = '*** Begin Patch\n*** Add File: ' + join(base, 'reviews/domain-exact-reuse-1650.jsonl') + '\n+' + evidence.map(JSON.stringify).join('\n+') + '\n';
for (const item of evidence) {
  const row = clauses.find(row => row.subrequirement_id === item.subrequirement_id), old = JSON.stringify(row);
  row.domain_exact_reuse_1650 = item;
  patch += '*** Update File: ' + join(base, 'clauses.jsonl') + '\n@@\n-' + old + '\n+' + JSON.stringify(row) + '\n';
}
patch += '*** End Patch'; execFileSync('apply_patch', [], { input: patch, stdio: ['pipe', 'inherit', 'inherit'] });
const receipt = { run_id: 'W5-1650-domain-exact-reuse-' + (process.argv[2] ?? 'a'), author: 'W5', started_at,
  finished_at: new Date().toISOString(), exit_code: 0, classification: 'EXACT_NAMED_CASE_AND_SOURCE_REUSE',
  behavioral_tests_rerun: false, rows: evidence.length, attachments: evidence.reduce((sum, row) => sum + row.selected_evidence.length, 0),
  artifact: join(root, 'receipt.json'), report: 'reviews/domain-exact-reuse-1650.md', whole_clause_pass: false };
writeFileSync(receipt.artifact, JSON.stringify(receipt, null, 2) + '\n');
assert.ok(!runs.some(row => row.run_id === receipt.run_id));
writeFileSync(join(base, 'runs.jsonl'), [...runs, receipt].map(JSON.stringify).join('\n') + '\n');
console.log(JSON.stringify(receipt));
