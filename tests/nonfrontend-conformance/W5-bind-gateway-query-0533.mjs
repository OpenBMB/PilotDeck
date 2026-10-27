import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const name = 'W5 0533 actual Gateway goal and todo tools share original live sink while cold query exposes durable fact boundary';
assert.ok(readFileSync(spec, 'utf8').includes(name));
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(row => row.run_id === 'W5-0503-local-ba'); assert.equal(run.exit_code, 0); assert.ok(run.passing.some(line => line.endsWith(name)));
const entry = { id: 'W5-0533-gateway-goal-todo-entity-query', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['goal/UNI-02/BEHAVIOR', 'goal/UNI-06/BEHAVIOR', 'goal/UNI-08/BEHAVIOR', 'goal/PROJECTION/BEHAVIOR', 'plan-todo/UNI-02/BEHAVIOR', 'plan-todo/UNI-06/BEHAVIOR', 'plan-todo/UNI-08/BEHAVIOR', 'plan-todo/PROJECTION/BEHAVIOR'],
  assertions: [name], test: spec, source: ['src/cli/createLocalGateway.ts', 'src/composition/entityQuery.ts', 'src/agent/runtime/observation/EntityTracking.ts', 'src/session/events/SessionEntitySource.ts'],
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  covered: 'Actual stdio AgentLoop invokes goal and todo tools through host session; one mutation per domain reaches original shared sink and Gateway runtime-live query, explicit memory/noncomplete semantics. Runtime-live pagination and foreign cursor/project refusal; queries leave sink/model unchanged. Cold Gateway returns unavailable empty domain history while original durable session.entry records remain equal with no model invocation.',
  remaining: 'This proves explicit current domain-history gap, not complete durable goal/todo entity history. Durable session.entry is committed fact projection only; no new domain history owner added. Deterministic local model and isolated native session files, not remote SDK or all entity families.',
  whole_clause_pass: false, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path; const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 65);
update(ledger, old.at(-1), old.at(-1) + '\n' + JSON.stringify(entry));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(entry); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
