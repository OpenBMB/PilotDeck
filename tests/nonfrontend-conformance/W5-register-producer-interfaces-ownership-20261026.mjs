import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = path.join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const rows = file => fs.readFileSync(path.join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1267); assert.equal(rows('coordination-requests.jsonl').length, 686); assert.equal(rows('changes.jsonl').length, 313);
function patch(file, before, after) { execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${path.join(dir, file)}\n@@\n${before.split('\n').map(x => '-' + x).join('\n')}\n${after.split('\n').map(x => '+' + x).join('\n')}\n*** End Patch\n` }); }
function append(file, value) { const last = fs.readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n').at(-1); patch(file, last, last + '\n' + value); }
const common = { report: 'reviews/producer-interfaces-and-w6-ownership-20261026.md', whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
const cases = ['producer-interfaces-successor-20261026-a', 'producer-interfaces-successor-20261026-b',
  'w6-receiver-independent-20261026', 'native-fallback-owner-20261026', 'native-fallback-drain-successor-20261026-b'];
let added = 0;
for (const name of cases) {
  const receiptPath = path.join(artifact, name, 'receipt.json'), receipt = JSON.parse(fs.readFileSync(receiptPath));
  assert.deepEqual(receipt.drift, []);
  for (const result of receipt.results) {
    append('runs.jsonl', JSON.stringify({ ...common, ...result, run_id: 'W5-' + name + '-' + result.id,
      receipt: receiptPath, candidate: receipt.candidate, drift: [], independent_W6_composition: name === 'w6-receiver-independent-20261026',
      independent_W5_domain_acceptance: false, classification: result.ok ? 'BOUNDED_PASS' : 'PRESERVED_TEST_FIXTURE_TYPE_FAILURE' })); added++;
  }
}
const setupPath = path.join(artifact, 'native-fallback-drain-successor-20261026/setup-receipt.json');
append('runs.jsonl', JSON.stringify({ ...common, ...JSON.parse(fs.readFileSync(setupPath)),
  run_id: 'W5-NATIVE-FALLBACK-DRAIN-SETUP-20261026', receipt: setupPath, classification: 'SETUP_FAILURE_ZERO_EXECUTED_TESTS' })); added++;
assert.equal(added, 9);
const delivery = { ...common, request_id: 'W5-PRODUCER-INTERFACES-FALLBACK-FINAL-B-20261026',
  responds_to: 'W6-PRODUCER-METADATA-INTERFACES-1317-20261026 and W6 standalone exact request',
  status: 'AUTHOR_INTERFACES_5_OF_5_TYPES_0_NATIVE_FALLBACK_1_OF_1_ORIGINAL_DRAIN_2_OF_2',
  candidate: path.join(artifact, 'producer-interfaces-successor-20261026-b/PilotDeck'),
  manifest: path.join(artifact, 'producer-interfaces-successor-20261026-b/inputs.json'), inputs: 1694,
  behavior: '5/5 natural0', types: '0/1398 natural0', first_fixture_type_failure_retained: true,
  actual_new_production_path: 'src/always-on/runtime/createApplyHandler.ts',
  earlier_W5_interface_paths: 'Eight production files frozen in producer-metadata-interfaces-1317-20261026;two providers unchanged C',
  original_drain_receipt: path.join(artifact, 'native-fallback-drain-successor-20261026-b/receipt.json'),
  native_owner_receipt: path.join(artifact, 'native-fallback-owner-20261026/receipt.json'),
  independent_acceptance: false, cron_multiwriter_cross_process_expectedRevision_required: true,
  request: 'Coordinator route exact final-B W5 nine-production-file delivery to W6 successor and W4 review;earlier sparse four cases now author-validated. Preserve all original reds;W1/W4 producer and final graph still required.' };
const review = { ...common, request_id: 'W5-W6-RECEIVER-OWNERSHIP-INDEPENDENT-20261026',
  status: 'BOUNDED_W6_RECEIVER_5_OF_5_NATIVE_LAZY_OWNERSHIP_1_OF_1_PASS_REQUIRES_RED_RETAINED',
  candidate: path.join(artifact, 'w6-receiver-independent-20261026/PilotDeck'),
  receipt: path.join(artifact, 'w6-receiver-independent-20261026/receipt.json'), inputs: 1693,
  independent_W6_composition: true, independent_W5_domain_acceptance: false, original_requires_result: '0/1 on W6 E remains',
  full_graph_accepted: false, findings: [],
  request: 'Coordinator decide requires plus explicit ownership traversal contract;bounded exact W6 finite delta reviewed with unchanged assertions,not closure of original requires-only red. W1/W4 exact producers and final same-candidate integration remain.' };
for (const request of [delivery, review]) append('coordination-requests.jsonl', JSON.stringify(request));
append('changes.jsonl', JSON.stringify({ ...common, change_id: delivery.request_id, production_edits: [delivery.actual_new_production_path],
  runs_added: 7, coordination_added: 1, new_raw_defects: 0, goal_status: 'active' }));
append('changes.jsonl', JSON.stringify({ ...common, change_id: review.request_id, production_edits: [],
  runs_added: 2, coordination_added: 1, new_raw_defects: 0, goal_status: 'active' }));
const current = 'reviews/finite-remainder-current-20261026.json';
patch(current, '    "runs": 1267,\n    "coordination": 686,\n    "changes": 313,', '    "runs": 1276,\n    "coordination": 688,\n    "changes": 315,');
patch(current, '  "production_edits": [],', '  "producer_interfaces_fallback_final_B": ' + JSON.stringify(delivery) + ',\n  "W6_receiver_ownership_independent": ' + JSON.stringify(review) + ',\n  "production_edits": [],');
const note = '2026-10-26 exact producer-interface/fallback successor-B:author5/5,types0/1398,1694 inputs,drift[]. Native fallback exact binding/held admission drain1/1 and unchanged original standalone3320 drain2/2 natural0,1695 each. First A fixture types3 retained;first drain capture ENOENT setup-only retained,no test credit. W6 exact frozen receiver-f independently5/5+native lazy ownership1/1,1693 inputs,drift[],W6 composition only. Original requires-only0/1 remains;ownership alternative needs coordinator traversal-contract decision. Final-B nine W5 production files includes new createApplyHandler return/selected dependency metadata,original cached stop lifecycle unchanged. Report reviews/producer-interfaces-and-w6-ownership-20261026.md. Ledger1276/688/315,original67/1096 unchanged,parent0,whole_clause_pass=false,goal active;W1/W4 producer/final G/remote binding remain. No cross-chat/provider/model/build/install.';
for (const file of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) append(file, '\n' + note);
JSON.parse(fs.readFileSync(path.join(dir, current)));
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));
