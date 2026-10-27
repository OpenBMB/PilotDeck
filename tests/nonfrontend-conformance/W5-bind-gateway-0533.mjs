import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]); assert.equal(names.length, 57);
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(row => row.run_id === 'W5-0503-local-al'); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
const entry = { id: 'W5-0533-managed-gateway-boot', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['sop/MAN/BEHAVIOR', 'sop/CONF/BEHAVIOR', 'sop/LIFE/BEHAVIOR'], assertions: [names[56]], test: spec,
  source: ['src/cli/createLocalGateway.ts', 'src/sop/execution/localSopV4.ts', 'src/sop/execution/SopExecutionHost.ts'],
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  covered: 'Actual createLocalGateway boot from local config selects installed managed service, maxConcurrency7 and authenticated ready; competing boot EADDRINUSE disposal cannot stop original; original DB exists, no auth.db, owner disposal stops endpoint.',
  remaining: 'No turn/model executed here. Isolated source closure lacks bundled assets/git metadata and logs bounded warnings; channel/HTTP adapter repair paths not exercised. Complete Gateway module graph, AgentLoop effect and real-provider remain separate.',
  whole_clause_pass: false, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path; const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 56);
update(ledger, old.at(-1), old.at(-1) + '\n' + JSON.stringify(entry));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(entry); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
