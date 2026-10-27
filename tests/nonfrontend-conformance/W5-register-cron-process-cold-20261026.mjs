import assert from 'node:assert/strict';
import { readFileSync } from './W5-archive-inputs-20261026.mjs';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const dir = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const rows = f => readFileSync(join(dir, f), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1220);
const report = 'reviews/cron-producer-process-cold-wire-20261026.md';
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-producer-process-cold-wire-20261026';
const runs = ['', '-b'].map((suffix, i) => {
 const receipt = base + suffix + '/receipt.json', r = JSON.parse(readFileSync(receipt));
 assert.deepEqual(r.drift, []); assert.deepEqual(r.author_changed, []);
 assert.equal(r.stages[0].counts.pass, 1); assert.equal(r.stages[1].exit_code, [1, 0][i]);
 assert.notEqual(r.stages[0].pid, r.stages[1].pid);
 assert.ok(Date.parse(r.stages[0].finished_at) <= Date.parse(r.stages[1].started_at));
 return { ...r, run_id: r.run_id + ['-HARNESS-PATH-ERROR', '-B'][i], receipt, report, run_credit: 1,
  classification: ['HARNESS_READER_PATH_ERROR_BEFORE_TEST_LOADING', 'AUTHOR_ORIGINAL_PRODUCER_EXIT_THEN_INDEPENDENT_PROCESS_COLD_WIRE_PASS'][i] };
});
const final = runs[1].observations[0];
assert.equal(final.readerPage.records.length, 2);
assert.deepEqual(final.readerPage.records.map(r => r.eventId), final.originalPage.records.map(r => r.eventId));
assert.equal(final.reader_model_requests, 0);
const updates = {
 'runs.jsonl': runs,
 'coordination-requests.jsonl': [
  { request_id: 'W5-CRON-EVENT-REPAIR-PROCESS-SUPPLEMENT-20261026', status: 'AUTHOR_EXACT_C_TWO_PROCESS_SUPPLEMENT_READY_FOR_COORDINATOR_ROUTED_REVIEW',
   report, receipt: runs[1].receipt, original_review_request: 'W5-CRON-RUN-EVENT-PROJECTION-REPAIR-INDEPENDENT-20261026',
   result: 'producer1/1 exits then reader1/1;773 unchanged;same native directory;two original stable event IDs;model0;no reseed/copy/replay;source/author drift[]',
   cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 },
  { request_id: 'W5-CURRENT-FINITE-STATE-REFRESH-1134-20261026', status: 'AUTHOR_CRON_EVENT_REPAIR_AND_HISTORICAL_W6_REVIEWS_BOUND_NO_GLOBAL_ACCEPTANCE',
   report, current_successor: 'reviews/finite-remainder-current-20261026.json',
   result: 'F03 implementation gap superseded only by author repair-c3/3/types0 plus process supplement;independent pending. W6 seven named historical scopes accepted;current Registry/C4 excluded.',
   cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 }
 ],
 'changes.jsonl': [{ change_id: 'W5-CRON-EVENT-PROCESS-COLD-SUPPLEMENT-20261026', report, runs_added: 2, coordination_added: 2,
  production_edits: [], new_raw_defects: 0, original_reds_preserved: true, independent_acceptance: false, whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' }]
};
for (const [f, values] of Object.entries(updates)) {
 const path = join(dir, f), last = readFileSync(path, 'utf8').trimEnd().split('\n').at(-1);
 execFileSync('apply_patch', [], { input: '*** Begin Patch\n*** Update File: ' + path + '\n@@\n ' + last + '\n' + values.map(v => '+' + JSON.stringify(v) + '\n').join('') + '*** End Patch\n' });
}
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));

