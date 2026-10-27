import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]); assert.equal(names.length, 58);
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(row => row.run_id === 'W5-0503-local-an'); assert.equal(run.exit_code, 0);
const entry = { id: 'W5-0533-installed-node-executor', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['sop/CALL/BEHAVIOR', 'sop/RUNTIME/BEHAVIOR', 'sop/LIFE/BEHAVIOR'], assertions: [names[57]], test: spec,
  source: ['src/sop/execution/createSopNodeExecutor.ts', 'src/sop/execution/SopExecutionHost.ts', 'src/sop/execution/SopExecutionClient.ts'],
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, first_fixture_red: 'W5-0503-local-am',
  covered: 'Installed actual Runtime to actual Host/node executor; validate before session creation, original call/run/attempt/turn metadata, explicit model wins over default, supported originalQuery prompt, structured result/null omission, output directory and once-only session disposal/committed result.',
  remaining: 'AgentHandle submit is injected; no actual model or AgentLoop/tool execution. am assumed default mapping forwards arbitrary input; corrected to supported originalQuery. External attachment/model/approval and full durable observation completeness remain separate.',
  whole_clause_pass: false, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path; const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 57);
update(ledger, old.at(-1), old.at(-1) + '\n' + JSON.stringify(entry));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(entry); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
