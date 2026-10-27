import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]); assert.equal(names.length, 54);
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const entries = [
  { id: 'W5-0533-goal-controls', index: 50, suffix: 'ag', clauses: ['goal/CALL/BEHAVIOR', 'goal/ENTITY/BEHAVIOR', 'goal/PROJECTION/BEHAVIOR'],
    source: ['src/goal/runtime/NativeGoalRuntime.ts', 'src/goal/projection/GoalProjection.ts'],
    covered: 'Original goal create/edit/pause/resume/block/resume/complete/clear/recreate, exact revisions1..9, original identity across clear, session refusal, stale CAS/query no writes or observations.',
    remaining: 'Local transcript/projection and process-local sink; config factory selection, cold process, durable shared history and alternative providers remain separate.' },
  { id: 'W5-0533-todo-controls', index: 51, suffix: 'ag', clauses: ['plan-todo/CALL/BEHAVIOR', 'plan-todo/PROJECTION/BEHAVIOR', 'plan-todo/RUNTIME/BEHAVIOR'],
    source: ['src/plan-todo/runtime/NativePlanTodoRuntime.ts', 'src/plan-todo/runtime/planTodoStateHelpers.ts'],
    covered: 'Original approved plan blocks effects until markdown todos; read-only and todo_write bypass, merge completion, exact10 progress reminder, original counters/query/no-op no extra writes, session refusal.',
    remaining: 'Local native provider; actual ToolRuntime side effects, sidecar ACK-loss, production teardown and durable history outside this assertion.' },
  { id: 'W5-0533-workflow-durable-controls', index: 52, suffix: 'ai', clauses: ['workflow/CALL/BEHAVIOR', 'workflow/LIFE/BEHAVIOR', 'workflow/PERSIST/BEHAVIOR'],
    source: ['src/workflow/runtime/WorkflowRun.ts', 'src/workflow/storage/JsonlWorkflowEventStore.ts'],
    covered: 'Actual JSONL pause at original step boundary, reconstructed provider resumes only second step; wrong owner refuses; original disposal promise aborts then drains late admitted result, one cancellation/no success; later start no-op leaves original log.',
    remaining: 'Local JSONL and injected adapter, no distributed writers or real external effects; retained ag/ah fixture reds were synchronous abort and throw-vs-no-op assumptions.',
    first_fixture_red: ['W5-0503-local-ag', 'W5-0503-local-ah'] },
  { id: 'W5-0533-task-pending-disposal-subscriptions', index: 53, suffix: 'aj', clauses: ['task/CALL/BEHAVIOR', 'task/LIFE/BEHAVIOR', 'task/EXT/BEHAVIOR'],
    source: ['src/task/runtime/BackgroundTaskRuntime.ts', 'src/task/runtime/BackgroundTaskCompletionEvents.ts'],
    covered: 'Pending original provider counts toward capacity; shared disposal stops admission/subscription, waits original start, signals exact handle then waits actual exit; removed subscriber absent, throwing subscriber isolated, surviving subscriber once, all subscriptions inactive after drain.',
    remaining: 'Injected DetachedShellPort; actual OS process group cleanup, nsjail resources and SDK historical completeness remain original-owner/environment work.' },
].map(({ index, suffix, ...entry }) => {
  const run = runs.find(row => row.run_id === 'W5-0503-local-' + suffix); assert.deepEqual(run.drift, []);
  assert.ok(run.passing.some(line => line.endsWith(names[index])));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [names[index]], test: spec, run_id: run.run_id,
    artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path; const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 50);
update(ledger, old.at(-1), old.at(-1) + '\n' + entries.map(JSON.stringify).join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const matches = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!matches.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...matches); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
