import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const review = 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/six-repairs-review-0603.md';
assert.ok(readFileSync(review, 'utf8').includes('8pass/1fail'));
const ids = new Set(['W5-CR-02', 'W5-CR-03', 'W5-AO-02', 'W5-AO-03', 'W5-AO-04', 'W5-AO-05']);
const patches = new Map();
const update = (path, before, after) => patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + after]);
for (const line of readFileSync(base + '/defects.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); if (!ids.has(row.id)) continue;
  assert.equal(row.status, 'FIXED_PENDING_REVIEW');
  row.independent_review_received_0633 = { reviewer: 'W4', disposition: 'INDEPENDENTLY_VERIFIED_BOUNDED',
    request: 'W4-C27', report: review, receipt: 'reviews/W4-C27-received-0633.md',
    actual_runs: ['R16-six-repairs-independent: exit1 8pass/1environment failure', 'R16-killed-independent: child-only exit0 1/1'],
    synthetic_final_9_of_9: false, whole_clause_acceptance: false, no_rerun_on_receipt: true };
  update(base + '/defects.jsonl', line, JSON.stringify(row));
}
for (const line of readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); if (!row.run_id.startsWith('W5-0633-tool-artifact-')) continue;
  assert.equal(row.exit_code, 0); assert.deepEqual(row.drift, []); assert.equal(row.passing.length, 20);
  row.independent_disposition = 'ACCEPTED_BOUNDED_EVIDENCE';
  row.review_report = 'reviews/W6/tool-artifact-lifecycle-0633.md'; row.aggregate_acceptance = false;
  update(base + '/runs.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
