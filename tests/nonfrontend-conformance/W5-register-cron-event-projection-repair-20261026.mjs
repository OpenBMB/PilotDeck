import assert from 'node:assert/strict';
import { readFileSync } from './W5-archive-inputs-20261026.mjs';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const ledger = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = p => JSON.parse(readFileSync(p));
const rows = f => readFileSync(join(ledger, f), 'utf8').trim().split('\n').map(JSON.parse);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-run-event-projection-repair-20261026';
const report = 'reviews/cron-run-event-projection-repair-20261026.md';
assert.equal(rows('runs.jsonl').length, 1215);
const runRows = ['', '-b', '-c'].map((suffix, index) => {
  const receipt = base + suffix + '/receipt.json', run = read(receipt);
  return { ...run, run_id: run.run_id + ['-INITIAL', '-B', '-C'][index], receipt, report,
    classification: ['AUTHOR_INITIAL_REPAIR_PASS', 'HARNESS_WIRE_CURSOR_EXPECTATION_FAILURE_RETAINED', 'AUTHOR_FINAL_REPAIR_PASS_INDEPENDENT_PENDING'][index],
    original_requirement_red: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-producer-event-query-20261026/receipt.json' };
});
assert.deepEqual(runRows.map(r => r.counts.pass), [2, 2, 3]);
assert.deepEqual(runRows.map(r => r.exit_code), [0, 1, 0]);
for (const run of runRows) assert.deepEqual(run.drift, []);
const type = read(base + '-c/types-b.json'); assert.equal(type.diagnostics, 0); assert.deepEqual(type.drift, []);
runRows[2].types = base + '-c/types-b.json';
runRows[2].historical_type_harness_failure = base + '-c/types.json';
const updates = {
  'runs.jsonl': runRows,
  'coordination-requests.jsonl': [
    { request_id: 'W5-CRON-RUN-EVENT-PROJECTION-REPAIR-INDEPENDENT-20261026', status: 'AUTHOR_FINAL_C_3_OF_3_TYPES0_READY_FOR_COORDINATOR_ROUTED_REVIEW', report,
      receipt: runRows[2].receipt, candidate: base + '-c/candidate', roots: runRows[2].production_edits,
      request: 'Coordinator route exact-c independent review;original producer0/1 retained;review stable native ordinal identity,run/session scope,missing/truncated/cursor incomplete and SDK original event binding. No worker-to-worker send.',
      whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false },
    { request_id: 'W5-CROSS-CHAT-ROUTING-CORRECTION-20261026', status: 'COORDINATION_ONLY_NO_FURTHER_WORKER_CROSS_CHAT_SENDS', report,
      result: 'Prior AO repair send is acknowledged as routing violation;existing R79 nonauthor evidence retained. Future handoff only ledger coordination for coordinator dispatch.',
      cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 }
  ],
  'changes.jsonl': [{ change_id: 'W5-CRON-RUN-EVENT-DURABLE-PROJECTION-REPAIR-20261026', report, runs_added: 3, coordination_added: 2,
    production_edits: runRows[2].production_edits, original_reds_preserved: true, new_raw_defects: 0, independent_acceptance: false,
    whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' }]
};
for (const [f, values] of Object.entries(updates)) {
  const path = join(ledger, f), last = readFileSync(path, 'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch', [], { input: '*** Begin Patch\n*** Update File: ' + path + '\n@@\n ' + last + '\n' + values.map(v => '+' + JSON.stringify(v) + '\n').join('') + '*** End Patch\n' });
}
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));

