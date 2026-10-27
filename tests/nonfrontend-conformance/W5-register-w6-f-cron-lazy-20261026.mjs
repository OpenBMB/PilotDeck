import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = path.join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const rows = file => fs.readFileSync(path.join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1256);
assert.equal(rows('coordination-requests.jsonl').length, 677);
assert.equal(rows('changes.jsonl').length, 305);
const fRoot = path.join(artifacts, 'W6/remediation/final-integration-successor-f-20261026');
const delivery = JSON.parse(fs.readFileSync(path.join(fRoot, 'integration-receipt.json')));
assert.equal(delivery.selectedJobsPass, true);
assert.equal(delivery.jobs.length, 13);
assert.deepEqual(delivery.inputDrift, []);
assert.deepEqual(delivery.taskProcesses, []);
const manifest = JSON.parse(fs.readFileSync(path.join(fRoot, 'inputs.json')));
assert.equal(manifest.inputs.length, 1687);
for (const entry of manifest.inputs) assert.ok(fs.readFileSync(entry.copy).equals(fs.readFileSync(entry.original)), entry.file);
const report = 'reviews/w6-f-integration-and-cron-lazy-consumed-20261026.md';
const common = { report, whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
function patch(file, before, after) {
  execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${path.join(dir, file)}\n@@\n${before.split('\n').map(line => '-' + line).join('\n')}\n${after.split('\n').map(line => '+' + line).join('\n')}\n*** End Patch\n` });
}
function append(file, value) {
  const last = fs.readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n').at(-1);
  patch(file, last, last + '\n' + value);
}
for (const [suffix, id] of [['', 'INITIAL-HARNESS'], ['-b', 'SUCCESSOR-B']]) {
  const receiptPath = path.join(artifacts, 'W5/cron-lazy-assembly-20261026' + suffix, 'receipt.json');
  const receipt = JSON.parse(fs.readFileSync(receiptPath));
  assert.equal(receipt.ok, suffix === '-b');
  assert.deepEqual(receipt.drift, []);
  append('runs.jsonl', JSON.stringify({ ...common, run_id: 'W5-CRON-LAZY-ASSEMBLY-20261026-' + id,
    receipt: receiptPath, ...receipt, classification: suffix ? 'BOUNDED_NATIVE_LAZY_ADMISSION_PASS' : 'TEST_IMMUTABLE_RECORD_MUTATION_FAILURE_PRESERVED',
    independent_acceptance: false, production_edits: [] }));
}
const update = { ...common, request_id: 'W5-W6-F-INTEGRATION-CRON-LAZY-CONSUMED-20261026',
  status: 'SELECTED_F_DELIVERY_AND_NATIVE_LAZY_CRON_BOUNDED_PASS_INDEPENDENT_FULL_GRAPH_PENDING',
  receipt: path.join(fRoot, 'integration-receipt.json'), candidate: manifest.candidate, inputs: 1687,
  selected_jobs: 13, new_W5_F_run_credit: 0, PlanTodo_original_cold: '1/1 natural0 unchanged original assertion',
  AO_all_five: '2/2 natural0 exact three roots', native_lazy_Cron: '1/1 natural0 successor-b;initial harness0/1 preserved',
  request: 'Coordinator route bounded root integration and remaining F08/W7 reviews;partial borrowed producers and constrained Linux remain. No full graph acceptance.',
  new_W5_behavior_runs: 2, new_W5_type_runs: 0, cron_multiwriter_cross_process_expectedRevision_required: true };
append('coordination-requests.jsonl', JSON.stringify(update));
append('changes.jsonl', JSON.stringify({ ...common, change_id: update.request_id, runs_added: 2, coordination_added: 1,
  production_edits: [], new_raw_defects: 0, new_type_runs: 0, goal_status: 'active' }));
const current = 'reviews/finite-remainder-current-20261026.json';
const parsed = JSON.parse(fs.readFileSync(path.join(dir, current)));
patch(current, '    "runs": 1256,\n    "coordination": 677,\n    "changes": 305,', '    "runs": 1258,\n    "coordination": 678,\n    "changes": 306,');
for (const [id, status, remaining] of [
  ['F03', 'AO_R83_CRON_R81_EXACT_F_SELECTED_INCLUSION_ACCEPTED_FULL_UNION_PENDING', 'F exact all-five roots and2/2 received with13 selected same-candidate jobs passing. R83/R81 independent domain evidence retained. No full graph/retention/all-schema claim;timer duplicate identity remains one final fact.'],
  ['F12b', 'EXACT_F_SELECTED_ROOT_SESSION_AND_NATIVE_LAZY_CRON_PASS_FULL_GRAPH_PENDING', 'W6 F root6/6/native session1/1/lifecycle27/27/types0 received;W5 native lazy Cron successor-b1/1 validates malformed selected store refusal before registration/read and exact facade/runtime retained identity. Initial immutable-record test failure retained. New root integration independent review and complete producer graph remain;borrowed providers explicitly partial.'],
  ['F12e', 'EXACT_F_ORIGINAL_NATIVE_COLD_WIRE_PASS_W7_SOURCE_REVIEW_PENDING', 'Unchanged original native writer/drain/fresh same-process Gateway/auth SDK assertion1/1 on F;three original durable complete PlanTodo facts retain IDs/sequence/time/turn,model0,readonly. Original0/1 retained. W7 independent source review,retention/source gaps and process-restart/full graph acceptance remain separate.'],
]) {
  const item = [...parsed.items, ...parsed.F12].find(item => item.id === id);
  patch(current, '      "status": ' + JSON.stringify(item.status) + ',', '      "status": ' + JSON.stringify(status) + ',');
  patch(current, '      "remaining": ' + JSON.stringify(item.remaining) + ',', '      "remaining": ' + JSON.stringify(remaining) + ',');
}
patch(current, '  "production_edits": [],', '  "W6_F_and_native_lazy_Cron_consumption": ' + JSON.stringify({ ...update, new_W5_runs: 2, frozen_F_inputs_byte_equal: true,
  W5_lazy_candidate_inputs: 1688, lazy_source_candidate_bytes_ns_mtime_drift: [], full_graph_accepted: false }) + ',\n  "production_edits": [],');
const note = '2026-10-26 W6 exact F terminal13 selected jobs all natural0/types0 consumed without duplicate run credit;1687 frozen inputs exact,PlanTodo original cold1/1/all-five AO2/2 included. W5 native lazy Cron successor-b1/1 natural0,1688 inputs,byte/ns-mtime drift[];malformed store refuses before registration/read,explicit retry exact facade/runtime identities. Initial immutable-record test0/1 retained. Report `reviews/w6-f-integration-and-cron-lazy-consumed-20261026.md`. Full producer graph/new root independent acceptance,F08/W7 review/constrained Linux remain;Cron cross-process multiwriter CAS mandatory. Ledger1258/678/306,original counts unchanged,parent0,whole_clause_pass=false,goal active. No production/type/build/provider/cross-chat action.';
for (const file of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) append(file, '\n' + note);
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));
