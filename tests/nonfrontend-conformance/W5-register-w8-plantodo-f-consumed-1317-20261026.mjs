import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const dir = path.join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const receiptPath = path.join(root, 'docs/plan/nonfrontend-conformance/W8/remediation/reviews/W1-plan-todo-f-1317-receipt.json');
const receipt = JSON.parse(fs.readFileSync(receiptPath));
assert.equal(receipt.status, 'REVIEW_PASS_BOUNDED'); assert.deepEqual(receipt.findings, []);
const rows = file => fs.readFileSync(path.join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1267); assert.equal(rows('coordination-requests.jsonl').length, 685); assert.equal(rows('changes.jsonl').length, 312);
function patch(file, before, after) { execFileSync('apply_patch', [], { input: `*** Begin Patch\n*** Update File: ${path.join(dir, file)}\n@@\n${before.split('\n').map(x => '-' + x).join('\n')}\n${after.split('\n').map(x => '+' + x).join('\n')}\n*** End Patch\n` }); }
function append(file, value) { const last = fs.readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n').at(-1); patch(file, last, last + '\n' + value); }
const request = { request_id: 'W5-W8-W1-PLANTODO-F-1317-CONSUMED-20261026', status: 'W8_INDEPENDENT_BOUNDED_SOURCE_REVIEW_PASS_CONSUMED',
  report: 'reviews/w8-w1-plantodo-f-consumed-1317-20261026.md', receipt: receiptPath, exact_F_inputs: 1687,
  original_cold: '1/1 natural0', source_controls: '6/6 natural0', dashboard: '1/1 natural0', harness_failures_preserved: true,
  r2_final_power_drift_receipt_missing: true, new_W5_run_credit: 0, full_graph_accepted: false,
  whole_clause_pass: false, parent_acceptance: 0, cross_chat_message_sent: false };
append('coordination-requests.jsonl', JSON.stringify(request));
append('changes.jsonl', JSON.stringify({ ...request, change_id: request.request_id, runs_added: 0, coordination_added: 1, production_edits: [], goal_status: 'active' }));
const current = 'reviews/finite-remainder-current-20261026.json';
patch(current, '    "runs": 1267,\n    "coordination": 685,\n    "changes": 312,', '    "runs": 1267,\n    "coordination": 686,\n    "changes": 313,');
patch(current, '  "production_edits": [],', '  "W8_W1_PlanTodo_F_review_consumed_1317": ' + JSON.stringify(request) + ',\n  "production_edits": [],');
patch(current, '      "remaining": "Unchanged original native writer/drain/fresh same-process Gateway/auth SDK assertion1/1 on F;three original durable complete PlanTodo facts retain IDs/sequence/time/turn,model0,readonly. Original0/1 retained. W8 independent W1-source review per coordinator12:47 (corrects earlier W7 routing),retention/source gaps and process-restart/full graph acceptance remain separate.",',
  '      "remaining": "W8 independent exact-F original cold1/1/source controls6/6/dashboard1/1 natural0 consumed. Bounded W1-source review satisfied;two harness failures and r2 final drift/power receipt gap retained. Fresh same-process Gateway only;retention,process restart,full producer graph and newer successor acceptance remain separate. Original0/1 retained.",');
const note = '2026-10-26 W8 assigned W1 PlanTodo exact-F review consumed:original cold1/1,source controls6/6,dashboard1/1 natural0;bounded review pass,no actionable finding,zero W5 rerun/duplicate credit. Two harness failures retained,r2 lacks final power/drift receipt;fresh same-process Gateway only. Report reviews/w8-w1-plantodo-f-consumed-1317-20261026.md. New producer-interface sparse successor remains unexecuted pending W6;full graph/system acceptance false. Ledger1267/686/313,original67/1096 unchanged,parent0,goal active.';
for (const file of ['status.md', 'handoff.md', 'reviews/finite-remainder-disposition-20261026.md']) append(file, '\n' + note);
JSON.parse(fs.readFileSync(path.join(dir, current)));
console.log(JSON.stringify({ runs: rows('runs.jsonl').length, coordination: rows('coordination-requests.jsonl').length, changes: rows('changes.jsonl').length }));
