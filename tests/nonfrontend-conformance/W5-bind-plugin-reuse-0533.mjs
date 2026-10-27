import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]);
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(row => row.run_id === 'W5-0503-local-aa'); assert.equal(run.exit_code, 0);
const entry = { id: 'W5-0533-plugin-observation', status: 'AUTHOR_EXECUTED_BOUNDED', clauses: ['plugins/LIFE/BEHAVIOR', 'plugins/PROJECTION/BEHAVIOR'],
  assertions: [names[44]], test: spec, source: ['src/extension/plugins/runtime/PluginRegistry.ts'], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  covered: 'Same sink publish generations1/2; exact old object lease delays dispose and confirmed retirement; query adds no effect; repeated total dispose invokes each original disposer once.',
  remaining: 'Injected local plugin objects; process-local observation, external package activation and durable history completeness remain separate.',
  whole_clause_pass: false, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path; const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const lines = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(lines.length, 44);
update(ledger, lines.at(-1), lines.at(-1) + '\n' + JSON.stringify(entry));
const reused = runs.find(row => row.run_id === 'W5-0533-sop-exact-reuse'); assert.equal(reused.exit_code, 0);
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const local = entry.clauses.includes(row.subrequirement_id);
  const old = reused.evidence.filter(value => value.clauses.includes(row.subrequirement_id)); if (!local && !old.length) continue;
  if (local) {
    row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
    row.continuation_0503.evidence.push(entry);
  }
  if (old.length) row.continuation_0533_reuse = { run_id: reused.run_id, artifact: reused.artifact,
    classification: 'EXISTING_NAMED_EVIDENCE_SOURCE_EQUALITY', whole_clause_pass: false, behavioral_tests_rerun: false,
    evidence: old, remaining: 'Exact selected source/test bytes equal recorded source revision; dependencies outside selected paths and whole-clause completeness not certified.' };
  update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
const runLines = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n');
const line = runLines.find(line => JSON.parse(line).run_id === 'W5-0503-w6-plugin-stop-b'); const reviewed = JSON.parse(line); assert.equal(reviewed.exit_code, 0);
reviewed.independent_disposition = 'ACCEPTED_BOUNDED_EVIDENCE'; reviewed.author_approval_required = false; reviewed.review_report = 'reviews/W6/plugin-stop-0533.md';
update(base + '/runs.jsonl', line, JSON.stringify(reviewed));
const excluded = { run_id: 'W5-0503-w6-plugin-stop-a-setup-excluded', author: 'W5', classification: 'SETUP_SOURCE_COMPARISON_EXCLUSION',
  cwd, command: ['node', 'tests/nonfrontend-conformance/W5-run-obligations-0503.mjs', 'w6-plugin-stop', 'a'], exit_code: 1,
  artifact: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-w6-plugin-stop-a/ui/server/utils/plugin-process-manager.js',
  reason: 'Current plugin source differs from repair05. Comparison refused before behavioral runner/receipt. Source copy retained; later b explicitly selects stable equal repair118.',
  behavioral_tests_executed: false, timestamp_policy: 'No runner timestamps available; none invented.', whole_clause_pass: false };
assert.ok(!runs.some(row => row.run_id === excluded.run_id)); update(base + '/runs.jsonl', runLines.at(-1), runLines.at(-1) + '\n' + JSON.stringify(excluded));
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
