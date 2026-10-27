import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = name => readFileSync(join(base, name), 'utf8');
const review = JSON.parse(read('reviews/w4-r60-consumed-20261025.json'));
const mapping = JSON.parse(read('reviews/automation-core-current-20261025.json'));
const defects = read('defects.jsonl').trimEnd().split('\n').map(JSON.parse);
let patch = '*** Begin Patch\n', linked = 0;
for (const line of read('clauses.jsonl').trimEnd().split('\n')) {
  const row = JSON.parse(line), parent = mapping.core.find(item => item.parent_id === row.clause_id);
  if (!parent) continue;
  assert.equal(Object.hasOwn(row, 'r60_exact_disposition_20261025'), false);
  const repairs = parent.recent_repairs.map(item => {
    const defect = defects.find(defect => defect.id === item.id);
    assert.equal(defect.status, 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR');
    return { id: item.id, ...defect.independent_r60_20261025 };
  });
  row.r60_exact_disposition_20261025 = { report: 'reviews/w4-r60-consumed-20261025.md', repairs,
    evidence_role: 'Supersedes only earlier pending independent-review status for these exact repairs; not new proof of the full clause text.',
    prior_requirements_remaining_and_reds_preserved: true, whole_clause_pass: false };
  patch += '*** Update File: ' + join(base, 'clauses.jsonl') + '\n@@\n-' + line + '\n+' + JSON.stringify(row) + '\n';
  linked++;
}
assert.equal(linked, 36);
const currentPath = join(base, 'reviews/automation-core-current-20261025.md');
const first = readFileSync(currentPath, 'utf8').split('\n')[0];
patch += '*** Update File: ' + currentPath + '\n@@\n-' + first + '\n+' + first
  + '\n+\n+2026-10-25 R60 successor: the historical pending-review statement below is superseded for CR19-24/AO25-29 only. Five exact W4 frozen receipts were consumed separately (6/6,13/13,6/6,4/4,12/12);11 supplemental defect dispositions and six repair requests are now independently verified within their frozen scope. See reviews/w4-r60-consumed-20261025.md. Current CR13,AO30,event gaps,all original remaining requirements and whole_clause_pass=false persist. No new execution or whole-current-closure acceptance.\n';
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
assert.equal(review.receipts.length, 5);
console.log(JSON.stringify({ clauses_linked: linked, new_behavior_runs: 0, whole_clause_pass: false }));
