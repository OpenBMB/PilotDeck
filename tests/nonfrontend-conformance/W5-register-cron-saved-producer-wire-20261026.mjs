import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const ledger = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const rows = f => readFileSync(join(ledger, f), 'utf8').trim().split('\n').map(JSON.parse);
const receipt = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-saved-producer-wire-20261026/receipt.json';
const run = JSON.parse(readFileSync(receipt));
assert.equal(rows('runs.jsonl').length, 1214);
assert.ok(!rows('runs.jsonl').some(r => r.run_id === run.run_id));
assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, 1);
assert.deepEqual(run.drift, []); assert.deepEqual(run.preservation_drift, []);
const report = 'reviews/cron-saved-producer-wire-20261026.md';
const updates = {
  'runs.jsonl': [{ ...run, receipt, report, classification: 'AUTHOR_ACTUAL_SAVED_CRON_RUN_COLD_SDK_WIRE_PASS_EVENT_REQUIREMENT_STILL_RED' }],
  'coordination-requests.jsonl': [{ request_id: 'W5-CRON-SAVED-PRODUCER-WIRE-20261026', status: 'BOUNDED_SAVED_RUN_WIRE_PASS_NO_EVENT_ACCEPTANCE', report, receipt, result: '1/1 natural0;original run identity;private native clone;producer not rerun;820 inputs;model0;readonly;source/preservation drift[]', whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false }],
  'changes.jsonl': [{ change_id: 'W5-CRON-SAVED-PRODUCER-WIRE-20261026', report, runs_added: 1, coordination_added: 1, new_raw_defects: 0, production_edits: [], original_reds_preserved: true, whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' }]
};
for (const [f, values] of Object.entries(updates)) {
  const path = join(ledger, f), last = readFileSync(path, 'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch', [], { input: '*** Begin Patch\n*** Update File: ' + path + '\n@@\n ' + last + '\n' + values.map(v => '+' + JSON.stringify(v) + '\n').join('') + '*** End Patch\n' });
}
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));

