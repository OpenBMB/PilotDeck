import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const dir = path.join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const rows = f => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1250); assert.equal(rows('coordination-requests.jsonl').length, 667);
assert.equal(rows('changes.jsonl').length, 296);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const receipt = path.join(artifacts, 'W5/plan-todo-native-cold-wire-20261026/receipt.json');
const raw = JSON.parse(fs.readFileSync(receipt));
assert.equal(raw.exit_code, 1); assert.equal(raw.counts.fail, 1); assert.equal(raw.counts.pass, 0);
assert.deepEqual(raw.source_drift, []); assert.deepEqual(raw.candidate_drift, []);
const observations = JSON.parse(fs.readFileSync(path.join(path.dirname(receipt), 'observations.json')));
assert.equal(observations.raw.records.length, 3); assert.equal(observations.raw.durability, 'durable');
assert.equal(observations.page.durability, 'memory'); assert.equal(observations.page.completeness, 'unavailable');
assert.equal(observations.page.records.length, 0); assert.equal(observations.modelRequests, 0);
const integrationPath = path.join(artifacts, 'W6/remediation/final-integration-successor-b-20261026/integration-receipt.json');
const integration = JSON.parse(fs.readFileSync(integrationPath));
assert.equal(integration.selectedJobs.length, 20); assert.equal(new Set(integration.selectedJobs.map(x => x.id)).size, 20);
for (const job of integration.selectedJobs) {
  const original = JSON.parse(fs.readFileSync(job.receipt));
  for (const [key, value] of Object.entries(original)) assert.deepEqual(job[key], value, `${job.id}:${key}`);
  assert.equal(job.ok, true); assert.equal(job.exit, 0); assert.equal(job.cwd, integration.candidate);
}
assert.deepEqual(integration.inputDrift, []); assert.deepEqual(integration.taskProcesses, []);
assert.equal(integration.types.selectedDiagnostics, 0); assert.equal(integration.types.otherDependencyDiagnostics, 0);
const report = 'reviews/plan-todo-native-cold-wire-requirement-red-20261026.md';
const common = { report, whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
const coordination = [
  { ...common, request_id: 'W5-PLAN-TODO-NATIVE-COLD-WIRE-REQUIREMENT-RED-20261026', status: 'EXISTING_F12E_GAP_ACTUAL_NATIVE_PRODUCER_COLD_SDK_REQUIREMENT_RED', receipt,
    result: 'Original three native PlanTodo mutations committed;original Gateway drained;fresh SDK session.entry durable/complete3 preserves IDs/sequences/times;plan-todo resolves runtime-live memory/unavailable/empty;repeat/read-only/model0;0/1 natural1',
    request: 'W1/W4 implement or bind original transcript durable PlanTodo projection per12:17 request;W6 include and execute this unchanged requirement in final candidate. No new authoritative store or mutation replay. Existing close/TCP/queued-input passes do not replace durable entity source.' },
  { ...common, request_id: 'W5-W6-B-INTEGRATION-RECEIPT-CONSUMED-20261026', status: 'EXACT_SELECTED_RECEIPT_LINKS_VERIFIED_NO_RERUN_NO_FINAL_ACCEPTANCE', receipt: integrationPath,
    result: '20 distinct selected jobs match linked passing result.json on same B,types0/0,inputDrift[],taskProcesses[];earlier failed attempts retained. No current HTTP inspection/rerun.',
    request: 'Coordinator consume selected delivery without duplicate W5 run credit;all-five AO input delta and original PlanTodo durable-source requirement remain mandatory before final acceptance.' }
];
const changes = [{ ...common, change_id: 'W5-PLAN-TODO-COLD-REQUIREMENT-RED-20261026', runs_added: 1, coordination_added: 2,
  new_behavior_runs: 1, new_type_runs: 0, new_raw_defects: 0, production_edits: [], historical_reds_preserved: true, goal_status: 'active' }];
for (const [f, values] of Object.entries({ 'runs.jsonl': [{ ...raw, receipt, report, classification: 'EXISTING_F12E_NATIVE_COLD_DURABLE_ENTITY_REQUIREMENT_RED' }],
  'coordination-requests.jsonl': coordination, 'changes.jsonl': changes })) {
  const full = path.join(dir, f), last = fs.readFileSync(full, 'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${full}\n@@\n ${last}\n${values.map(v => '+' + JSON.stringify(v) + '\n').join('')}*** End Patch\n` });
}
const note = '2026-10-26 PlanTodo original cold-query requirement red0/1 natural1 on frozen B+one W5 assertion1644 inputs:three native mutations committed;original Gateway/storage drained;fresh SDK session.entry durable/complete3 preserves original IDs/sequence/time;plan-todo only runtime-live memory/unavailable/empty,repeat/read-only/model0. Source/candidate drift[]. Report `reviews/plan-todo-native-cold-wire-requirement-red-20261026.md`;precise W1/W4 source and W6 final-candidate request supplemented,no production edit/new raw defect. W6 B consolidated20 linked distinct passing selected receipts/types0/0 verified read-only;earlier failed11/14 attempt retained,not final independent acceptance. All-five AO independent/input delta and PlanTodo/final same-candidate remain open. Ledger1251/669/297;original counts unchanged,parent0,whole_clause_pass=false,goal active. No current HTTP inspection/rerun/build/provider/cross-chat send.';
for (const f of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) {
  const full = path.join(dir, f), last = fs.readFileSync(full, 'utf8').trimEnd().split('\n').at(-1);
  execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${full}\n@@\n ${last}\n+\n+${note}\n*** End Patch\n` });
}
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));
