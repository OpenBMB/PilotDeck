import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const dir = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const rows = f => readFileSync(join(dir, f), 'utf8').trim().split('\n').map(JSON.parse);
const read = p => JSON.parse(readFileSync(p));
assert.equal(rows('coordination-requests.jsonl').length, 644); assert.equal(rows('changes.jsonl').length, 283);
const r76 = read(join(root, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/c4-final-d-cron-history-review-0216.json'));
const f12 = read(join(root, 'docs/plan/nonfrontend-conformance/W3/remediation/reviews/W4/sidecar-close-verification-20261026.json'));
assert.equal(r76.C4_final_d.pass, 7); assert.equal(r76.cron_history.pass, 2);
assert.deepEqual(r76.source_drift, []); assert.deepEqual(r76.preservation_drift, []);
assert.deepEqual(f12.runs.map(r => r.counts.pass), [4, 1]); assert.equal(f12.types.diagnostics, 0);
assert.deepEqual(f12.candidate_drift, []); assert.deepEqual(f12.preservation_drift, []);
const report = 'reviews/r76-f12e-independent-consumed-20261026.md';
const updates = {
 'coordination-requests.jsonl': [
 { request_id: 'W5-W4-R76-C4-CRON-HISTORY-INDEPENDENT-CONSUMED-20261026', status: 'EXACT_FINAL_D7_AND_HISTORY2_INDEPENDENT_ACCEPTANCE_CONSUMED_NO_RERUN',
   report, receipt: r76.receipt, result: 'C4 final-d7/7;Cron history2/2 natural0;no drift;current PluginRuntime equal;W6 real adapter/full graph not accepted', cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 },
 { request_id: 'W5-W3-F12E-CLOSE-INDEPENDENT-CONSUMED-20261026', status: 'SECOND_CLOSE_DEFECT_BOUNDED_INDEPENDENT_CLOSED_EXACT_W4_REPAIR',
   report, receipt: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W3/remediation/review-W4-sidecar-close-20261026/receipt.json',
   result: 'W3 nonauthor close4/4+nativeTCP1/1 natural0/types0/1342;current sidecar source equal;one awaited transport close/native writer joined;durable PlanTodo source still open',
   cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 }
 ],
 'changes.jsonl': [{ change_id: 'W5-R76-F12E-EXISTING-INDEPENDENT-CONSUMED-20261026', report, runs_added: 0, coordination_added: 2,
  production_edits: [], new_raw_defects: 0, original_reds_preserved: true, duplicate_independent_credit: 0, whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' }]
};
for (const [f, values] of Object.entries(updates)) {
 const path = join(dir, f), last = readFileSync(path, 'utf8').trimEnd().split('\n').at(-1);
 execFileSync('apply_patch', [], { input: '*** Begin Patch\n*** Update File: ' + path + '\n@@\n ' + last + '\n' + values.map(v => '+' + JSON.stringify(v) + '\n').join('') + '*** End Patch\n' });
}
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));

