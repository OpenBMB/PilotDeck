import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const name = 'W5 0533 goal and todo pending commit remains invisible and failed original releases only its queued successor';
assert.ok(readFileSync(spec, 'utf8').includes(name));
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(row => row.run_id === 'W5-0503-local-as'); assert.equal(run.exit_code, 0); assert.ok(run.passing.some(line => line.endsWith(name)));
const entry = { id: 'W5-0533-pending-session-commit', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['goal/LIFE/BEHAVIOR', 'goal/RUNTIME/BEHAVIOR', 'goal/UNI-03/BEHAVIOR', 'plan-todo/LIFE/BEHAVIOR', 'plan-todo/RUNTIME/BEHAVIOR', 'plan-todo/UNI-03/BEHAVIOR'],
  assertions: [name], test: spec, source: ['src/goal/runtime/NativeGoalRuntime.ts', 'src/plan-todo/runtime/NativePlanTodoRuntime.ts'],
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  covered: 'Both runtimes hold original transcript append pending while successor queues; queries and observations stay unchanged, original error identity retained, queue advances after failure, only successor commits one fact/observation at original session/turn, goal revision remains1; handles stable and foreign session refused.',
  remaining: 'In-memory transcript with injected pending append refusal. Session owner controls admission/disposal; no owned runtime dispose API. Does not establish durable cold-process observation completeness or shared transcript crash semantics.',
  whole_clause_pass: false, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path; const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 60);
update(ledger, old.at(-1), old.at(-1) + '\n' + JSON.stringify(entry));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(entry); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
