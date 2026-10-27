import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]);
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(row => row.run_id === 'W5-0503-local-z'); assert.equal(run.exit_code, 0);
const entry = { id: 'W5-0533-sop-observation', status: 'AUTHOR_EXECUTED_BOUNDED', clauses: ['sop/PERSIST/BEHAVIOR', 'sop/PROJECTION/BEHAVIOR'],
  assertions: [names[43]], test: spec, source: ['src/sop/staffdeck/SopStateStore.ts:425'], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  covered: 'Committed revisions1/2 reach same sink with exact original session; new store reads/modelContext and rejected stale CAS preserve bytes/mtime and emit no extra mutation.',
  remaining: 'Process-local sink; no cold historical observation completeness. Fixture y expected0/1 but local store initializes revision1; corrected z passes and y remains retained.',
  whole_clause_pass: false, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path; const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const lines = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(lines.length, 43);
update(ledger, lines.at(-1), lines.at(-1) + '\n' + JSON.stringify(entry));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(entry); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
const line = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').find(line => JSON.parse(line).run_id === 'W5-0503-w6-desktop-a');
const reviewed = JSON.parse(line); assert.equal(reviewed.exit_code, 0);
reviewed.independent_disposition = 'ACCEPTED_BOUNDED_EVIDENCE'; reviewed.author_approval_required = false; reviewed.review_report = 'reviews/W6/desktop-readiness-0533.md';
update(base + '/runs.jsonl', line, JSON.stringify(reviewed));
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
