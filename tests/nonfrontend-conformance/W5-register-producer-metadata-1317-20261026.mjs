import assert from 'node:assert/strict';
import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = path.join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/producer-metadata-interfaces-1317-20261026';
const manifest = JSON.parse(fs.readFileSync(path.join(artifact, 'manifest.json')));
const r84 = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W4/remediation/R84-ao-quiescent-recovery-1317/receipt.json';
const receipt = JSON.parse(fs.readFileSync(r84));
assert.equal(receipt.natural_exit, true); assert.equal(receipt.exit_code, 0); assert.equal(receipt.counts.pass, 1);
for (const key of ['source_drift', 'candidate_drift', 'first_failure_drift', 'original_native_drift', 'preservation_drift']) assert.deepEqual(receipt[key], []);
const rows = file => fs.readFileSync(path.join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1267); assert.equal(rows('coordination-requests.jsonl').length, 683); assert.equal(rows('changes.jsonl').length, 310);
for (const input of manifest.inputs) {
  assert.ok(fs.readFileSync(input.copy).equals(fs.readFileSync(input.original)));
  assert.equal(String(fs.statSync(input.original, { bigint: true }).mtimeNs), input.source_mtime_ns);
}
function patch(file, before, after) {
  execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${path.join(dir, file)}\n@@\n${before.split('\n').map(x => '-' + x).join('\n')}\n${after.split('\n').map(x => '+' + x).join('\n')}\n*** End Patch\n` });
}
function append(file, value) {
  const last = fs.readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n').at(-1);
  patch(file, last, last + '\n' + value);
}
const common = { report: 'reviews/producer-metadata-interfaces-1317-20261026.md', whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
const delivery = { ...common, request_id: manifest.id, responds_to: 'W6-PRODUCER-METADATA-INTERFACES-1317-20261026',
  status: 'W5_IMPLEMENTED_SPARSE_FROZEN_PENDING_W6_SAME_CANDIDATE_VALIDATION', manifest: path.join(artifact, 'manifest.json'),
  candidate: manifest.candidate, input_count: 9, production_delivery_paths: manifest.production_delta_paths,
  actual_modified_production_paths: manifest.production_delta_paths.filter(file => !file.endsWith('ProjectStorageProvider.ts')),
  new_behavior_runs: 0, new_type_runs: 0, pending_tests: 4, validation: manifest.validation, no_competing_runner: true,
  cron_multiwriter_cross_process_expectedRevision_required: true, full_graph_accepted: false,
  request: 'Coordinator route exact nine-file sparse handoff to W6 named successor;run original red and four new cases/types only within exact union. W1/W4 producer deliveries and W8 review remain separate.' };
const consumed = { ...common, request_id: 'W5-W4-R84-F08-CONSUMED-1317-20261026', status: 'INDEPENDENT_BOUNDED_F08_QUIESCENT_RECOVERY_PASS_CONSUMED',
  receipt: r84, result: '1/1 natural0', inputs: 820, new_W5_run_credit: 0, independent_bounded_acceptance: true,
  unknown_effect_reconciled: false, live_shared_home_recovery_accepted: false, full_graph_accepted: false };
for (const request of [delivery, consumed]) {
  append('coordination-requests.jsonl', JSON.stringify(request));
  append('changes.jsonl', JSON.stringify({ ...common, change_id: request.request_id, runs_added: 0, coordination_added: 1,
    production_edits: request === delivery ? delivery.actual_modified_production_paths : [], new_raw_defects: 0, goal_status: 'active' }));
}
const current = 'reviews/finite-remainder-current-20261026.json';
patch(current, '    "runs": 1267,\n    "coordination": 683,\n    "changes": 310,', '    "runs": 1267,\n    "coordination": 685,\n    "changes": 312,');
patch(current, '      "status": "ORIGINAL_QUIESCENT_EXERCISE_FINITE_AUTHOR_PASS_1247_REVIEW_PENDING",',
  '      "status": "INDEPENDENT_BOUNDED_F08_QUIESCENT_RECOVERY_PASS_R84",');
patch(current, '      "remaining": "Author bounded manual admission evidence only;exact nonauthor review remains. No live shared-home recovery,old-effect reconciliation,automatic/TTL/PID-only reclaim,power-loss or final system integration acceptance.",',
  '      "remaining": "W4 R84 exact820-input independent1/1 natural0 closes bounded nonauthor review. No live shared-home recovery,old-effect reconciliation,automatic/TTL/PID-only reclaim,power-loss or final system integration acceptance.",');
patch(current, '  "production_edits": [],', '  "producer_metadata_interfaces_1317": ' + JSON.stringify(delivery) + ',\n  "W4_R84_F08_consumed_1317": ' + JSON.stringify(consumed) + ',\n  "production_edits": [],');
const note = '2026-10-26 W6 exact producer-metadata interfaces implemented/frozen nine files:eight W5 production delivery files plus four pending tests. Manager/Runtime/NativePlanTodo accept selected snapshots;lazy Cron propagation,exact producer binding and all dependency/capability references retained/refused before lifecycle admission. No competing runner,zero new behavior/types;scoped diff/copy byte+ns-mtime only. W4 R84 F08 exact820-input independent1/1 natural0 consumed,zero duplicate run credit;bounded nonauthor review closes,old unknown remains unreconciled. Report reviews/producer-metadata-interfaces-1317-20261026.md. Mandatory multiwriter cross-process expectedRevision retained. Ledger1267/685/312,original67/1096 unchanged,parent0,whole_clause_pass=false,goal active;W6 union/W1-W4 producer/W8 source review pending. No cross-chat/provider/build/install.';
for (const file of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) append(file, '\n' + note);
JSON.parse(fs.readFileSync(path.join(dir, current)));
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));
