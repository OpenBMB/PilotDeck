import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]); assert.equal(names.length, 56);
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(row => row.run_id === 'W5-0503-local-ak'); assert.equal(run.exit_code, 0);
const entries = [
  { id: 'W5-0533-session-bundle-consumers', index: 54,
    clauses: ['goal/MAN/BEHAVIOR', 'goal/CONF/BEHAVIOR', 'plan-todo/MAN/BEHAVIOR', 'plan-todo/CONF/BEHAVIOR'],
    source: ['src/cli/SessionGoalBundle.ts', 'src/cli/SessionPlanTodoBundle.ts'],
    covered: 'Actual session bundles select native runtimes over original shared transcript/projection/sink; plan files forward exact project path to injected original storage; session fencing, three exact events, query no writes, borrowed transcript remains usable.',
    remaining: 'Local session bundle consumer, not full Gateway createSession graph, external replacement profiles, sidecar or durable history completeness.' },
  { id: 'W5-0533-workflow-composition-consumer', index: 55,
    clauses: ['workflow/MAN/BEHAVIOR', 'workflow/CONF/BEHAVIOR', 'workflow/CALL/BEHAVIOR'],
    source: ['src/workflow/runtime/WorkflowComposition.ts', 'src/workflow/runtime/WorkflowControl.ts'],
    covered: 'Actual composeWorkflow returns original run/control; control start/pause/resume/status/dispose/cancel forward to one admitted run, shared dispose, durable owner-bound JSONL remains readable and cold restore never reexecutes settled steps.',
    remaining: 'Local caller-owned composition with injected adapter; no global registry or external profile selection is provided by this API; distributed writers and real effects remain separate.' },
].map(({ index, ...entry }) => ({ ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [names[index]], test: spec,
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' }));
const patches = new Map(); const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path; const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 54);
update(ledger, old.at(-1), old.at(-1) + '\n' + entries.map(JSON.stringify).join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const matches = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!matches.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...matches); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
