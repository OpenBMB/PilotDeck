import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]);
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(row => row.run_id === 'W5-0503-local-u'); assert.equal(run.exit_code, 0);
const definitions = [
  ['discovery-process-lock', 39, ['always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'], ['src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/runtime/DiscoveryScheduler.ts'], 'Actual child owns native wx lock; parent scheduler and direct acquire refuse; after explicit owner release parent admits one fire and releases its own lock.', 'Orderly owner release only; abrupt discovery-lock recovery and distributed filesystems remain separate.'],
  ['sop-killed-owner', 40, ['sop/LIFE/BEHAVIOR', 'sop/PERSIST/BEHAVIOR'], ['src/sop/staffdeck/SopStateStore.ts', 'src/session/persistence/JsonlSessionPersistence.ts'], 'Actual child persists original SOP successful_tool_names and owns transcript lock; SIGKILL leaves exact lock, cold SOP read restores facts and replacement writer refuses without deleting original lock.', 'Bounded storage owner only, not full killed AgentLoop or automatic recovery. Residual lock needs explicit owner cleanup contract; no manual lock deletion performed.'],
];
const entries = definitions.map(([id, index, clauses, source, covered, remaining]) => ({ id: 'W5-0533-' + id, status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses, assertions: [names[index]], test: spec, source, run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  covered, remaining, whole_clause_pass: false, independent_review: 'W4 pending' }));
const patches = new Map();
const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path;
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const lines = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(lines.length, 39);
update(ledger, lines.at(-1), [lines.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected);
  update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
const line = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').find(line => JSON.parse(line).run_id === 'W5-0503-w6-dialog-a');
const reviewed = JSON.parse(line); assert.equal(reviewed.exit_code, 0);
reviewed.independent_disposition = 'ACCEPTED_BOUNDED_EVIDENCE'; reviewed.author_approval_required = false; reviewed.review_report = 'reviews/W6/manual-dialog-0533.md';
update(base + '/runs.jsonl', line, JSON.stringify(reviewed));
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
