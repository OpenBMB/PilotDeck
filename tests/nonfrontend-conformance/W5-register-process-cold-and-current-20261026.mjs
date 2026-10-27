import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const rows = file => readFileSync(join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
const receipt = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-producer-process-cold-wire-20261026/receipt.json';
const run = read(receipt);
assert.ok(!rows('runs.jsonl').some(row => row.run_id === run.run_id));
assert.equal(rows('runs.jsonl').length, 1213);
assert.equal(rows('coordination-requests.jsonl').length, 635);
assert.equal(rows('changes.jsonl').length, 278);
assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
assert.equal(run.stages.length, 2);
for (const stage of run.stages) {
  assert.equal(stage.exit_code, 0); assert.equal(stage.natural_exit, true);
  assert.equal(stage.counts.pass, 1); assert.equal(stage.counts.fail, 0);
}
assert.notEqual(run.stages[0].pid, run.stages[1].pid);
assert.ok(Date.parse(run.stages[0].finished_at) <= Date.parse(run.stages[1].started_at));
const independentPath = 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-discovery-owner-59-0131-receipt.json';
const independent = read(join(root, independentPath));
assert.equal(independent.status, 'REVIEW_PASS_BOUNDED_DISCOVERY_TOKEN_POINTER_WEB');
assert.equal(independent.execution.passed, 12); assert.equal(independent.execution.exit, 0);
assert.equal(independent.source.author_unchanged, true); assert.deepEqual(independent.findings, []);
const report = 'reviews/process-cold-wire-and-request59-consumed-20261026.md';
const updates = {
  'runs.jsonl': [{ ...run, receipt, report, classification: 'AUTHOR_ACTUAL_AO_PRODUCER_EXIT_THEN_NEW_PROCESS_SDK_WIRE_PASS', composite_stages: 2, run_credit: 1 }],
  'coordination-requests.jsonl': [
    { request_id: 'W5-AO-PRODUCER-PROCESS-COLD-WIRE-20261026', status: 'FROZEN_AUTHOR_TWO_PROCESS_COLD_QUERY_PASS', receipt, report, result: 'producer1/1 exits before reader1/1;original native directory;two complete pages6+6;model0;readonly;819 inputs;drift[]', production_edits: [], whole_clause_pass: false, parent_acceptance: 0 },
    { request_id: 'W5-W7-REQUEST59-INDEPENDENT-CONSUMED-20261026', status: 'BOUNDED_WEB_TOKEN_POINTER_REVIEW_CONSUMED_NO_RERUN', receipt: independentPath, report, result: 'W7 exact W8d1613 inputs;12/12 natural0;18 omitted-token rejections;controlled Gateway apply;no duplicate W5 run credit', cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 }
  ],
  'changes.jsonl': [{ change_id: 'W5-PROCESS-COLD-REQUEST59-FINITE-SUCCESSOR-20261026', report, structured_successor: 'reviews/finite-remainder-current-20261026.json', runs_added: 1, coordination_added: 2, new_raw_defects: 0, production_edits: [], historical_reds_preserved: true, whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' }]
};
for (const [file, values] of Object.entries(updates)) {
  const path = join(dir, file), last = readFileSync(path, 'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch', [], { input: '*** Begin Patch\n*** Update File: ' + path + '\n@@\n ' + last + '\n' + values.map(value => '+' + JSON.stringify(value) + '\n').join('') + '*** End Patch\n' });
}
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length, defects_physical: rows('defects.jsonl').length }));

