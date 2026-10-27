import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]);
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const definitions = [
  ['ao-four-phase', 23, 'k', ['always-on/CALL/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'], ['src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/workspace/SnapshotCopyProvider.ts'], 'Scheduler -> discovery/plan tool -> real snapshot/workspace tool -> execution -> report tool; four exact child IDs, one parent history/cycle, original project unchanged, cooldown prevents next effect.', 'No live model, business publish, git-worktree, cross-process durability or paid provider.'],
  ['ao-claim-failure', 24, 'l', ['always-on/LIFE/BEHAVIOR'], ['src/always-on/runtime/DiscoveryFire.ts:462'], 'Original error returned and zero dispatch, but execution context remains after rejected persistence claim.', 'W5-AO-02 confirmed open; production repair not authorized.'],
  ['ao-incompatible', 25, 'l', ['always-on/PERSIST/BEHAVIOR', 'always-on/TYPES/BEHAVIOR'], ['src/always-on/storage/DiscoveryStateStore.ts', 'src/always-on/storage/DiscoveryPlanStore.ts', 'src/always-on/storage/WorkCycleStore.ts'], 'Malformed JSON/future schemas reject mutations while all original files remain unchanged.', 'All entry/enum variants and partial multi-file migration still separate.'],
  ['goal-todo-observation', 26, 'n', ['goal/PERSIST/BEHAVIOR', 'goal/PROJECTION/BEHAVIOR', 'plan-todo/PERSIST/BEHAVIOR', 'plan-todo/PROJECTION/BEHAVIOR'], ['src/goal/runtime/NativeGoalRuntime.ts', 'src/plan-todo/runtime/NativePlanTodoRuntime.ts'], 'Failed commits invisible; later commits share same sink; concurrent goal CAS one winner/todo merges retained; checkpoint restores exact snapshots; reads do not append.', 'In-memory transcript/checkpoint; no cold-process completeness, sidecar ACK or production teardown claim.'],
  ['workflow-query', 27, 'n', ['workflow/PROJECTION/BEHAVIOR'], ['src/workflow/runtime/WorkflowRun.ts', 'src/workflow/storage/JsonlWorkflowEventStore.ts'], 'Five original committed actions reach same sink with run ID; new provider restores exact snapshot and start/query do not repeat effect.', 'Same-process cold provider; multiwriter/distributed lease and durable observation completeness unexecuted.'],
  ['cron-killed-process', 28, 'o', ['cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR'], ['src/cron/runtime/CronRuntime.ts'], 'Actual W5 child SIGKILL after IPC Gateway admission; two reconstructed runtimes emit one original unknown history and no redispatch.', 'macOS Node process crash only; no fsync/power loss, real external effect or Windows guarantee.'],
  ['task-query', 29, 'p', ['task/PERSIST/BEHAVIOR', 'task/PROJECTION/BEHAVIOR'], ['src/task/runtime/BackgroundTaskRuntime.ts', 'src/task/storage/BackgroundTaskSnapshotStore.ts'], 'Pending snapshot before fake shell; exact task/session/output/completion and sink facts; cold filesystem provider restores without spawn or duplicate completion.', 'Injected shell; native process cleanup/Linux execution-world and historical query completeness remain respective obligations.'],
  ['task-incompatible', 30, 'p', ['task/TYPES/BEHAVIOR', 'task/PERSIST/BEHAVIOR'], ['src/task/storage/BackgroundTaskSnapshotStore.ts'], 'Malformed/future snapshot rejects construction and preserves original bytes.', 'Other invalid record fields and failed write cleanup remain separate.'],
];
const entries = definitions.map(([id, index, suffix, clauses, source, covered, remaining]) => {
  const run = runs.find(run => run.run_id === 'W5-0503-local-' + suffix); const name = names[index]; assert.ok(run && name);
  assert.ok([...run.passing, ...run.failing].some(line => line.endsWith(name)), name);
  return { id: 'W5-0503-' + id, status: run.failing.some(line => line.endsWith(name)) ? 'CONFIRMED_PRODUCTION_COUNTEREXAMPLE' : 'AUTHOR_EXECUTED_BOUNDED',
    clauses, assertions: [name], test: spec, source, run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, covered, remaining,
    whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map();
const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path;
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl';
const oldLines = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(oldLines.length, 23);
update(ledger, oldLines.at(-1), [oldLines.at(-1), ...entries.map(JSON.stringify)].join('\n'));
const clauses = base + '/clauses.jsonl';
for (const line of readFileSync(clauses, 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id));
  if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected.map(({ id, assertions, test, source, run_id, artifact, covered, remaining, status }) => ({ id, assertions, test, source, run_id, artifact, covered, remaining, status })));
  update(clauses, line, JSON.stringify(row));
}
const defect = { id: 'W5-AO-02', canonical_id: 'W5-AO-02', status: 'CONFIRMED_OPEN_NO_PRODUCTION_REPAIR_AUTHORITY',
  source: 'src/always-on/runtime/DiscoveryFire.ts:462', before: 'Execution context/override registered before persisted executing claim and outside its cleanup try/finally.',
  actual: 'Injected updateStatus(executing) failure preserves original rejection and zero Gateway submits, but execution run context remains after public rerunPlan rejects. Runtime.stop later clears it.',
  expected: 'Rejected pre-effect claim must release the exact context/override before returning; cleanup must encompass pre-dispatch writes.',
  first_red: 'W5-0503-local-l', artifact: entries[1].artifact, test: spec, assertion: entries[1].assertions[0],
  owner: 'W5 Always-On production owner; repair authorization separate', independent_review: 'W4 pending',
  note: 'No production fix; retained source and first red. Override assertion follows failing context assertion and was not reached; override leak is source evidence only.' };
for (const [path, row] of [[base + '/defects.jsonl', defect], [base + '/coordination-requests.jsonl', {
  request_id: 'W5-AO-02-REPAIR', source_obligation_id: defect.id, owner_wave: 'W5', status: defect.status,
  files: [defect.source], assertion: defect.expected, artifact: defect.artifact, scope_note: 'Written W5 coordination only; no messages, production repair or W4 disposition.' }]]) {
  const lines = readFileSync(path, 'utf8').trim().split('\n'); assert.ok(!lines.some(line => line.includes('W5-AO-02')));
  update(path, lines.at(-1), lines.at(-1) + '\n' + JSON.stringify(row));
}
const runPath = base + '/runs.jsonl'; const line = readFileSync(runPath, 'utf8').trim().split('\n').find(line => JSON.parse(line).run_id === 'W5-0503-w6-mcp-a');
const run = JSON.parse(line); run.independent_disposition = 'ACCEPTED_BOUNDED_EVIDENCE'; run.author_approval_required = false; run.review_report = 'reviews/W6/mcp-0503.md';
update(runPath, line, JSON.stringify(run));
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
