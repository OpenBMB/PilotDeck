import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = path.join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const rows = file => fs.readFileSync(path.join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1260);
assert.equal(rows('coordination-requests.jsonl').length, 679);
assert.equal(rows('changes.jsonl').length, 307);
function patch(file, before, after) {
  execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${path.join(dir, file)}\n@@\n${before.split('\n').map(line => '-' + line).join('\n')}\n${after.split('\n').map(line => '+' + line).join('\n')}\n*** End Patch\n` });
}
function append(file, value) {
  const last = fs.readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n').at(-1);
  patch(file, last, last + '\n' + value);
}
const report = 'reviews/producer-owner-gaps-1317-20261026.md';
const common = { report, whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
const receiptPath = path.join(artifacts, 'native-producer-gaps-20261026/receipt.json');
const receipt = JSON.parse(fs.readFileSync(receiptPath));
assert.equal(receipt.exit, 1); assert.equal(receipt.pass, 0); assert.equal(receipt.fail, 3);
assert.deepEqual(receipt.drift, []);
append('runs.jsonl', JSON.stringify({ ...common, ...receipt, run_id: 'W5-NATIVE-PRODUCER-GAPS-20261026',
  receipt: receiptPath, classification: 'F12B_THREE_NATIVE_PRODUCER_REQUIREMENT_REDS', production_edits: [], new_raw_defects: 0 }));
const request = { ...common, request_id: 'W5-PRODUCER-OWNER-GAPS-1317-20261026', responds_to: 'Coordinator13:17',
  status: 'CONCRETE_SCOPE_OWNER_PRODUCER_GAPS_AND_ORIGINAL_MINIMAL_REDS_DELIVERED', receipt: receiptPath,
  result: '0/3 natural1,1688 exact-F+test inputs,byte/ns-mtime drift[]',
  original_requirement: 'F12b root/session/generation and entity/module ownership aggregation;all1096 retained',
  owners: { W5: ['CronProjectStorageProvider/CronTaskStore native store authority and lock-lifecycle producer', 'AlwaysOnProjectStorageProvider five actual store objects'],
    W4: ['ProjectSessionReadSideBundle/ProjectSessionCatalog/ProjectSessionTranscriptReader exact backend-associated readonly producer'],
    W1: ['ProjectSessionStorage original storage records plus writer/projection/backend exact object associations;shared helper authority'],
    W6: ['root/session/generation original producer reception,exact placeholder substitution,lazy runtime reachability,published fallback association'] },
  request: 'Coordinator route exact producer-return/receiver contract by unique owners;W5 native-provider owner work permitted. Preserve original records and authority;no consumer placeholder completeness. Existing lazy graph red separately registered. No cross-batch edit or cross-chat send.',
  production_edits: [], new_raw_defects: 0, full_graph_accepted: false };
append('coordination-requests.jsonl', JSON.stringify(request));
const f08 = path.join(artifacts, 'ao-manual-quiescent-recovery-20261026-b');
const f08Receipt = JSON.parse(fs.readFileSync(path.join(f08, 'receipt.json')));
assert.equal(f08Receipt.exit_code, 0); assert.equal(f08Receipt.counts.pass, 1);
assert.ok(fs.readFileSync(path.join(f08, 'candidate', f08Receipt.test)).equals(fs.readFileSync(path.join(root, f08Receipt.test))));
append('coordination-requests.jsonl', JSON.stringify({ ...common, request_id: 'W5-F08-EXACT-BOUNDED-W4-REVIEW-1317-20261026',
  responds_to: 'Coordinator13:17', status: 'STABLE_ORIGINAL_ASSERTION_CANDIDATE_RECEIPT_READY_FOR_W4', candidate: f08Receipt.candidate,
  receipt: path.join(f08, 'receipt.json'), test: f08Receipt.test, source_inputs: 820, result: '1/1 natural0',
  observations: path.join(f08, 'recovery-observations.json'), original_red: f08Receipt.original_failed_receipt,
  producer_receipt: f08Receipt.producer_receipt, no_rerun: true,
  request: 'Coordinator dispatch W4 exact original private-clone quiescent exercise;all owners stopped before maintenance,new admission only,old unknown/effects untouched;no crash producer rerun/live shared-home/automatic reclaim/full union claim.' }));
append('changes.jsonl', JSON.stringify({ ...common, change_id: request.request_id, runs_added: 1, coordination_added: 2,
  production_edits: [], new_raw_defects: 0, new_type_runs: 0, goal_status: 'active' }));
const current = 'reviews/finite-remainder-current-20261026.json';
patch(current, '    "runs": 1260,\n    "coordination": 679,\n    "changes": 307,', '    "runs": 1261,\n    "coordination": 681,\n    "changes": 308,');
patch(current, '  "production_edits": [],', '  "producer_owner_gaps_1317": ' + JSON.stringify({ ...request, F08_exact_W4_review_request: 'W5-F08-EXACT-BOUNDED-W4-REVIEW-1317-20261026',
  scope_mapping_checked: true, W1_source_reviewer: 'W8', goal_turn_classification: 'progress' }) + ',\n  "production_edits": [],');
const note = '2026-10-26 coordinator13:17 concrete producer gaps delivered:exact-F native3 assertions0/3 natural1,1688 inputs,byte/ns-mtime drift[]. Cron store borrowed only;AO five stores unbound/catalog-reader borrowed;native PlanTodo lacks original writer/projection/storage producer association. Exact W5/W4/W1/W6 production files and unique scope owners in `reviews/producer-owner-gaps-1317-20261026.md`;shared helper W1 authority not generalized from earlier W5 exception. F08 exact820-input stable candidate/original assertion1/1 receipt+saved home supplied for W4 coordinator dispatch,no rerun. No production/new raw defect/cross-chat/provider/build. Ledger1261/681/308,original67/1096 unchanged,parent0,whole_clause_pass=false,goal active;turn progress.';
for (const file of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) append(file, '\n' + note);
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));
